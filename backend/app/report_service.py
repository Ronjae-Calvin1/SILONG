"""
Help requests and hazard reports: rules and queries. The routes are in
report_routes.py and only call the functions here.

Two kinds of report (docs/REDESIGN.md, "Help requests and hazard reports"):

  help    "I need help". Goes to Admins only. Never public. The sender sees
          only their own reports and a status: New, Being handled, Resolved.
  hazard  People within the near-me range see an approximate spot with no
          details. It is "Unconfirmed" after HAZARD_UNCONFIRMED_PHONES reports
          from different phones, and "Verified" once an Admin
          verifies it. Until one of those, only Admins (and the sender, in
          "my reports") see it.

Phone ID: a random value from the browser, used for "my reports". It is not
proof of identity. Only its SHA-256 hash is stored (no salt on purpose: it must
stay the same after a restart, and the ID is long and random, so a salt adds
nothing). A hash is never sent out.

Hazards about the same place: a new hazard report within HAZARD_MERGE_METERS of
the first report of an OPEN hazard joins it (same group_id). One phone counts
once per hazard: a second report from the same phone for the same hazard
returns the first one. Admin actions on a hazard apply to the whole group.
A closed (resolved or false) hazard is never joined; a new report starts a new one.

A sender can cancel their own report while it is still New (see cancel). A cancelled report is closed
and is not a false report. In a hazard group it simply leaves the group: it no longer counts for the
phones, the report count or the Admin actions. The group keeps its identity: the public id, the
approximate spot and the category stay those of the FIRST report of the group (the row whose id is the
group_id), even when that row was cancelled, so the hazard the public sees never changes because one
sender took their report back.

Functions here add rows and audit entries to the session; the ones that
change data commit once at the end (the change and its audit entry together).
"""
import hashlib
import math
import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException, Request
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import audit, config
from .database import SessionLocal
from .evac_service import distance_m, hash_ip
from .models import BlockedPhone, ForgivenPhone, HazardGoneFlag, Report, User

HELP, HAZARD = "help", "hazard"
NEW, BEING_HANDLED, RESOLVED, FALSE, CANCELLED = "new", "being_handled", "resolved", "false", "cancelled"
OPEN = (NEW, BEING_HANDLED)
CLOSED = (RESOLVED, FALSE, CANCELLED)

# The `status` filter of the Admin list. "resolved" is every closed report (resolved, marked false and cancelled by
# the sender) and is what include_closed already lists; "all" is open and closed together.
STATUS_FILTER = {
    "new": (NEW,),
    "handling": (BEING_HANDLED,),
    "resolved": CLOSED,
    "all": OPEN + CLOSED,
}

# What the SENDER sees. A report marked false shows as Resolved: the sender
# gets the three words from the design, and never the reason. A report the sender cancelled shows as Cancelled.
PUBLIC_STATUS = {NEW: "new", BEING_HANDLED: "being_handled", RESOLVED: "resolved", FALSE: "resolved", CANCELLED: "cancelled"}
PUBLIC_LABEL = {"new": "New", "being_handled": "Being handled", "resolved": "Resolved", "cancelled": "Cancelled"}

PHONE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")
METERS_PER_DEGREE = 111_320


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)  # naive UTC, like the other tables


class ReportError(HTTPException):
    def __init__(self, status_code: int, message: str, headers: Optional[dict] = None):
        super().__init__(status_code=status_code, detail=message, headers=headers)


# ------------------------------------------------------------ phone ID

def hash_phone_id(phone_id: str) -> str:
    return hashlib.sha256(f"silong-phone-v1:{phone_id}".encode()).hexdigest()


def phone_hash_from_header(value: Optional[str], required: bool) -> Optional[str]:
    """The stored hash for the X-Phone-Id header. Missing or malformed -> 400 (when required)."""
    if value is None or value == "":
        if required:
            raise ReportError(400, "A phone ID is required (header X-Phone-Id: 16 to 64 letters, digits, - or _).")
        return None
    if not PHONE_ID_RE.match(value):
        raise ReportError(400, "The phone ID is not valid (header X-Phone-Id: 16 to 64 letters, digits, - or _).")
    return hash_phone_id(value)


def block_expires_at(row: BlockedPhone) -> Optional[datetime]:
    """When a block ends by itself (config.BLOCK_EXPIRES_DAYS), or None when it never does."""
    if config.BLOCK_EXPIRES_DAYS <= 0:
        return None
    return row.blocked_at + timedelta(days=config.BLOCK_EXPIRES_DAYS)


def _block_expired(row: BlockedPhone, now: Optional[datetime] = None) -> bool:
    end = block_expires_at(row)
    return end is not None and end <= (now or _now())


def is_blocked(db: Session, phone_hash: str) -> bool:
    """True while the phone is blocked. A block that has run out no longer counts, even before the cleanup removes its row."""
    row = db.query(BlockedPhone).filter(BlockedPhone.phone_hash == phone_hash).first()
    return row is not None and not _block_expired(row)


def _forgive(db: Session, phone_hash: str, now: Optional[datetime] = None) -> None:
    """Start the phone's false-report count from zero (see ForgivenPhone). The caller commits."""
    now = now or _now()
    row = db.get(ForgivenPhone, phone_hash)
    if row is None:
        db.add(ForgivenPhone(phone_hash=phone_hash, since=now))
    else:
        row.since = now


def lift_expired_blocks(db: Session, now: Optional[datetime] = None) -> int:
    """
    Remove the blocks that have run out (config.BLOCK_EXPIRES_DAYS; 0 = never). Each lifted phone
    starts with a clean false-report count. Returns how many it lifted and writes one audit entry
    (as "(system)") when it lifted any. Safe to run any time.
    """
    if config.BLOCK_EXPIRES_DAYS <= 0:
        return 0
    now = now or _now()
    lifted = 0
    for row in db.query(BlockedPhone).all():
        if _block_expired(row, now):
            _forgive(db, row.phone_hash, now)
            db.delete(row)
            lifted += 1
    if lifted:
        audit.record(db, None, "report.block_expired", detail={"lifted": lifted, "after_days": config.BLOCK_EXPIRES_DAYS})
    db.commit()
    return lifted


def list_blocked_phones(db: Session) -> List[dict]:
    """Blocked phones, newest first. Only the row number, the date and the count: never the phone ID or its hash."""
    out = []
    for row in db.query(BlockedPhone).order_by(BlockedPhone.id.desc()).all():
        if _block_expired(row):
            continue
        out.append(dict(id=row.id, blocked_at=row.blocked_at, false_reports=row.false_reports, expires_at=block_expires_at(row)))
    return out


def unblock_phone(db: Session, user: User, block_id: int, request: Optional[Request]) -> dict:
    """Lets the phone send reports again, with a fresh false-report count. Audited with the person's name."""
    row = db.get(BlockedPhone, block_id)
    if row is None:
        raise ReportError(404, "That blocked phone was not found. It may already have been unblocked.")
    info = dict(id=row.id, false_reports=row.false_reports)
    _forgive(db, row.phone_hash)
    db.delete(row)
    audit.record(db, user, "report.phone_unblocked", target=f"blocked_phone:{info['id']}",
                 detail={"false_reports": info["false_reports"]}, request=request)
    db.commit()
    return info


# ------------------------------------------------------------ locations

def approximate(lat: float, lng: float) -> Tuple[float, float]:
    """
    The middle of the HAZARD_APPROX_METERS square the point falls in. The same
    point always gives the same answer, so asking again and again cannot
    average the error away.
    """
    step_lat = config.HAZARD_APPROX_METERS / METERS_PER_DEGREE
    step_lng = step_lat / max(math.cos(math.radians(lat)), 0.01)
    return (
        round((math.floor(lat / step_lat) + 0.5) * step_lat, 5),
        round((math.floor(lng / step_lng) + 0.5) * step_lng, 5),
    )


# ------------------------------------------------------------ hazard groups

def hazard_state(rows: List[Report]) -> str:
    """\"verified\" | \"unconfirmed\" | \"pending\" (not enough different phones yet, not public)."""
    if any(r.verified_at is not None for r in rows):
        return "verified"
    if len({r.phone_hash for r in rows}) >= config.HAZARD_UNCONFIRMED_PHONES:
        return "unconfirmed"
    return "pending"


def _group_rows(rows: List[Report]) -> Dict[int, List[Report]]:
    groups: Dict[int, List[Report]] = defaultdict(list)
    for r in rows:
        groups[r.group_id if r.group_id is not None else r.id].append(r)
    for g in groups.values():
        g.sort(key=lambda r: r.id)
    return groups


def _open_hazard_groups(db: Session) -> Dict[int, List[Report]]:
    rows = db.query(Report).filter(Report.kind == HAZARD, Report.status.in_(OPEN)).order_by(Report.id).all()
    return _group_rows(rows)


def _hazard_group_of(db: Session, row: Report) -> List[Report]:
    """Every row of the hazard group, cancelled ones included."""
    return db.query(Report).filter(Report.kind == HAZARD, Report.group_id == row.group_id).order_by(Report.id).all()


def _group_key(row: Report) -> int:
    return row.group_id if row.group_id is not None else row.id


def _anchors(db: Session, groups: Dict[int, List[Report]]) -> Dict[int, Report]:
    """
    The row that gives each hazard its public identity: the first report of the group (id == group_id), even
    when its sender cancelled it. Only if that row is gone (purged) the first open row stands in, as before.
    """
    found = {}
    if groups:
        found = {r.id: r for r in db.query(Report).filter(Report.kind == HAZARD, Report.id.in_(list(groups))).all()}
    return {key: found.get(key, rows[0]) for key, rows in groups.items()}


def _live(rows: List[Report]) -> List[Report]:
    """The rows of a hazard group that still count (not cancelled). A group with none left is returned whole."""
    live = [r for r in rows if r.status != CANCELLED]
    return live or rows


# ------------------------------------------------------------ sending

def create_report(
    db: Session, kind: str, lat: float, lng: float, contact: Optional[str], note: Optional[str],
    phone_hash: str, ip: str, category: Optional[str] = None,
    people: Optional[int] = None, can_move: Optional[str] = None,
) -> Tuple[Report, bool]:
    """
    Add a report. Returns (report, created). created is False when this phone
    already reported this hazard: the earlier report is returned and nothing is added.
    The caller checks the block and the limits first and commits afterwards.
    """
    now = _now()
    base = dict(
        kind=kind, phone_hash=phone_hash, ip_hash=hash_ip(ip), latitude=lat, longitude=lng,
        contact=contact, note=note, status=NEW, created_at=now, updated_at=now,
        category=category, people=people, can_move=can_move,
    )
    if kind == HELP:
        row = Report(**base)
        db.add(row)
        return row, True

    # Hazard: join the nearest open hazard within the merge distance, or start one.
    nearest: Optional[List[Report]] = None
    nearest_m = float(config.HAZARD_MERGE_METERS)
    open_groups = _open_hazard_groups(db)
    anchors = _anchors(db, open_groups)
    for key, rows in open_groups.items():
        d = distance_m(lat, lng, anchors[key].latitude, anchors[key].longitude)
        if d <= nearest_m:
            nearest, nearest_m = rows, d

    if nearest is None:
        row = Report(**base)
        db.add(row)
        db.flush()  # gets the id
        row.group_id = row.id
        return row, True

    for r in nearest:
        if r.phone_hash == phone_hash:
            return r, False

    first = nearest[0]
    row = Report(**base)
    row.group_id = first.group_id
    row.status = first.status  # a group is always in one state
    row.taken_by, row.taken_at = first.taken_by, first.taken_at
    verified = next((r for r in nearest if r.verified_at is not None), None)
    if verified is not None:
        row.verified_by, row.verified_at = verified.verified_by, verified.verified_at
    db.add(row)
    return row, True


# ------------------------------------------------------------ what the public sees

def _my_report(r: Report, groups: Dict[int, List[Report]], anchors: Dict[int, Report]) -> dict:
    status = PUBLIC_STATUS[r.status]
    key = _group_key(r)
    hazard_id = anchors[key].id if r.kind == HAZARD and r.status in OPEN and key in groups else None
    return dict(
        id=r.id, kind=r.kind, status=status, label=PUBLIC_LABEL[status], category=r.category,
        latitude=r.latitude, longitude=r.longitude, note=r.note,
        created_at=r.created_at, updated_at=r.updated_at,
        verified=r.kind == HAZARD and r.verified_at is not None,
        hazard_id=hazard_id,
    )


def reports_of_phone(db: Session, phone_hash: str, limit: int = 100) -> List[dict]:
    """The phone's own reports, newest first: its own location, a status, nothing about who handled it."""
    rows = db.query(Report).filter(Report.phone_hash == phone_hash).order_by(Report.id.desc()).limit(limit).all()
    groups = _open_hazard_groups(db)  # same grouping as nearby_hazards, so the ids are always equal
    anchors = _anchors(db, groups)
    return [_my_report(r, groups, anchors) for r in rows]


def _public_hazard(rows: List[Report], anchor: Report, state: str, a_lat: float, a_lng: float) -> dict:
    """One open hazard as the public sees it: the approximate spot, a status, nothing else. `rows` are the open reports; `anchor` gives the id and category."""
    return dict(
        id=anchor.id, latitude=a_lat, longitude=a_lng, category=anchor.category,
        status=state, label="Verified" if state == "verified" else "Unconfirmed",
        report_count=len(rows), last_reported_at=max(r.created_at for r in rows),
    )


def nearby_hazards(db: Session, lat: float, lng: float) -> List[dict]:
    """
    Open hazards that are Unconfirmed or Verified, within NEAR_ME_KM, as an
    approximate spot and a status. Nothing else. The distance is measured to the
    approximate spot (not the real one), so asking from many places cannot
    reveal more than the spot shows.
    """
    radius_m = config.NEAR_ME_KM * 1000
    out = []
    groups = _open_hazard_groups(db)
    anchors = _anchors(db, groups)
    for key, rows in groups.items():
        state = hazard_state(rows)
        if state == "pending":
            continue
        anchor = anchors[key]
        a_lat, a_lng = approximate(anchor.latitude, anchor.longitude)
        if distance_m(lat, lng, a_lat, a_lng) > radius_m:
            continue
        out.append(_public_hazard(rows, anchor, state, a_lat, a_lng))
    out.sort(key=lambda h: h["id"])
    return out


def verified_hazards(db: Session) -> List[dict]:
    """
    Every open hazard that an Admin verified, anywhere, in the same shape as
    nearby_hazards: an approximate spot and a status. No position and no distance.
    Unconfirmed, Pending, Resolved and False hazards are not included.
    """
    out = []
    groups = _open_hazard_groups(db)
    anchors = _anchors(db, groups)
    for key, rows in groups.items():
        if hazard_state(rows) != "verified":
            continue
        anchor = anchors[key]
        a_lat, a_lng = approximate(anchor.latitude, anchor.longitude)
        out.append(_public_hazard(rows, anchor, "verified", a_lat, a_lng))
    out.sort(key=lambda h: h["id"])
    return out


def flag_gone(db: Session, phone_hash: str, hazard_id: int, lat: float, lng: float) -> None:
    """
    A phone near an open hazard says "It is gone". This only records one flag for the Admins (see
    _item: gone_reports, may_be_gone); nothing the public sees changes. `hazard_id` is the public id
    (the same one nearby_hazards gives). Only an open hazard that is Unconfirmed or Verified can be
    flagged: anything else gives the same 404. The position must be within NEAR_ME_KM of the hazard's
    APPROXIMATE spot (the same measure as nearby_hazards), else 403. The position is used here only
    and is never stored. A phone flags a hazard once; again is safe and changes nothing.
    """
    groups = _open_hazard_groups(db)
    anchors = _anchors(db, groups)
    key = next((k for k in groups if anchors[k].id == hazard_id), None)
    if key is None or hazard_state(groups[key]) == "pending":
        raise ReportError(404, "Hazard not found.")
    a_lat, a_lng = approximate(anchors[key].latitude, anchors[key].longitude)
    if distance_m(lat, lng, a_lat, a_lng) > config.NEAR_ME_KM * 1000:
        raise ReportError(403, "You need to be near this hazard to say it is gone.")
    if db.query(HazardGoneFlag.id).filter(HazardGoneFlag.group_id == key, HazardGoneFlag.phone_hash == phone_hash).first():
        return
    db.add(HazardGoneFlag(group_id=key, phone_hash=phone_hash, created_at=_now()))
    try:
        db.commit()
    except IntegrityError:  # the same phone sent it twice at once: the flag is already there
        db.rollback()


# ------------------------------------------------------------ what Admins see

def _item(rows: List[Report], viewer: Optional[str] = None, anchor: Optional[Report] = None,
          gone: Optional[Dict[int, int]] = None) -> dict:
    """
    One line of the Admin list: a help request, or a whole hazard group. `viewer` is the signed-in Admin's name (for is_mine).
    `rows` are the reports that still count (a cancelled report in a hazard group is left out; a group that is
    cancelled all through has only cancelled rows). `anchor` is the first report of the hazard group: its id is
    the item's id, so the id stays the same when that report was cancelled and matches the public hazard id.
    `gone` is {hazard group: number of phones that said "It is gone"} (see _gone_counts); only an OPEN hazard
    uses it, so a help request and a closed hazard always get 0 and False.
    """
    first = rows[0]
    is_hazard = first.kind == HAZARD
    state = hazard_state(rows) if is_hazard else None
    latest = max(rows, key=lambda r: r.updated_at)
    verified = next((r for r in rows if r.verified_at is not None), None)
    contacts, notes, categories = [], [], []
    for r in rows:
        if r.category and r.category not in categories:
            categories.append(r.category)
        if r.contact and r.contact not in contacts:
            contacts.append(r.contact)
        if r.note and r.note not in notes:
            notes.append(r.note)
    gone_reports = (gone or {}).get(_group_key(first), 0) if is_hazard and first.status in OPEN else 0
    return dict(
        id=anchor.id if anchor is not None else first.id, kind=first.kind, status=first.status,
        is_new_help=first.kind == HELP and first.status == NEW,
        category=first.category, categories=categories,
        people=first.people if first.kind == HELP else None,
        can_move=first.can_move if first.kind == HELP else None,
        latitude=first.latitude, longitude=first.longitude,
        contacts=contacts, notes=notes,
        created_at=first.created_at, updated_at=latest.updated_at,
        taken_by=first.taken_by, closed_by=first.closed_by,
        is_mine=viewer is not None and first.status == BEING_HANDLED and first.taken_by == viewer,
        distance_m=None,
        resolution_note=first.resolution_note, false_reason=first.false_reason,
        verified=verified is not None, verified_by=verified.verified_by if verified else None,
        hazard_state=state,
        phones=len({r.phone_hash for r in rows}), report_count=len(rows),
        gone_reports=gone_reports, may_be_gone=gone_reports >= config.GONE_FLAGS_TO_REVIEW,
    )


def _gone_counts(db: Session, keys) -> Dict[int, int]:
    """{hazard group: number of different phones that said \"It is gone\"} for the given groups (one query)."""
    keys = list(keys)
    if not keys:
        return {}
    rows = (db.query(HazardGoneFlag.group_id, func.count(HazardGoneFlag.id))
            .filter(HazardGoneFlag.group_id.in_(keys)).group_by(HazardGoneFlag.group_id).all())
    return {k: n for k, n in rows}


def admin_list(
    db: Session, include_closed: bool = False, kind: Optional[str] = None, viewer: Optional[str] = None,
    mine: bool = False, lat: Optional[float] = None, lng: Optional[float] = None, since: Optional[datetime] = None,
    status: Optional[str] = None,
) -> dict:
    """
    For the Admin screens (poll about every RESPONDER_REFRESH_SECONDS).
    `new_help_count` / `has_new_help` is the red alert: help requests nobody has
    taken yet. They are counted over ALL open reports, whatever the filters are.

    mine      only reports this Admin is handling (taken_by is `viewer`); with include_closed also the ones they took and closed.
    lat, lng  each item gets `distance_m` from that point (the list order stays most-urgent-first).
    since     only items that changed at or after that time (naive UTC). Closed items that changed are included
              too, so a polling screen can drop a report another Admin just closed. Use the last `server_time`.
    status    new, handling, resolved (closed: resolved, marked false and cancelled by the sender) or all (open and closed). Not given: open
              reports only, or everything with include_closed, as before. When given it decides which statuses are
              listed and include_closed has no further say. It combines with mine, kind, since and distance.
    """
    wanted = STATUS_FILTER[status] if status is not None else None
    server_time = _now()  # taken BEFORE the query: a change made while it runs is seen by the next poll
    q = db.query(Report)
    if since is not None:
        changed = q.filter(Report.updated_at >= since).all()
        groups = {r.group_id if r.group_id is not None else r.id for r in changed if r.kind == HAZARD}
        # A new "It is gone" flag is a change too: the Admin screen must see gone_reports go up. (The flag does not
        # touch updated_at, so the sender's own report does not change either.)
        groups |= {g for (g,) in db.query(HazardGoneFlag.group_id).filter(HazardGoneFlag.created_at >= since).all()}
        rows = [r for r in changed if r.kind == HELP]
        if groups:
            rows += db.query(Report).filter(Report.kind == HAZARD, Report.group_id.in_(groups)).all()
        if kind:
            rows = [r for r in rows if r.kind == kind]
        rows.sort(key=lambda r: r.id)
    else:
        if wanted is not None:
            q = q.filter(Report.status.in_(wanted))
        elif not include_closed:
            q = q.filter(Report.status.in_(OPEN))
        if kind:
            q = q.filter(Report.kind == kind)
        rows = q.order_by(Report.id).all()

    items = [_item([r], viewer) for r in rows if r.kind == HELP]
    groups = _group_rows([r for r in rows if r.kind == HAZARD])
    cancelled_only = [k for k, g in groups.items() if all(r.status == CANCELLED for r in g)]
    if cancelled_only:  # a cancelled report whose hazard goes on is not a line of its own: the hazard is
        alive = db.query(Report.group_id).filter(
            Report.kind == HAZARD, Report.group_id.in_(cancelled_only), Report.status != CANCELLED).distinct().all()
        for (k,) in alive:
            groups.pop(k, None)
    anchors = _anchors(db, groups)
    gone = _gone_counts(db, groups)
    items += [_item(_live(g), viewer, anchors[k], gone) for k, g in groups.items()]
    if wanted is not None:  # also narrows the `since` list (a group is always in one state)
        items = [i for i in items if i["status"] in wanted]
    if mine:
        items = [i for i in items if i["taken_by"] is not None and i["taken_by"] == viewer]
    if lat is not None and lng is not None:
        for i in items:
            i["distance_m"] = round(distance_m(lat, lng, i["latitude"], i["longitude"]))

    def order(i: dict):
        rank = 0 if i["is_new_help"] else 1 if i["status"] in OPEN else 2
        return (rank, i["id"] if rank < 2 else -i["id"])  # open: longest waiting first; closed: newest first

    items.sort(key=order)

    new_help = db.query(Report).filter(Report.kind == HELP, Report.status == NEW).count()
    latest = db.query(Report.id).order_by(Report.id.desc()).first()
    return dict(
        server_time=server_time,
        refresh_seconds=config.RESPONDER_REFRESH_SECONDS,
        new_help_count=new_help,
        has_new_help=new_help > 0,
        latest_report_id=latest[0] if latest else None,
        items=items,
    )


def admin_counts(db: Session, viewer: str) -> dict:
    """
    The badge numbers, from a few COUNT queries (no rows are loaded). A hazard is one report for all
    its reports about the same place. Only open reports count.
    """
    def count(status: str, taken_by: Optional[str] = None) -> int:
        n = 0
        for kind in (HELP, HAZARD):
            q = db.query(Report).filter(Report.kind == kind, Report.status == status)
            if taken_by is not None:
                q = q.filter(Report.taken_by == taken_by)
            if kind == HELP:
                n += q.count()
            else:  # one per group (a group is always in one state)
                n += q.with_entities(func.count(func.distinct(func.coalesce(Report.group_id, Report.id)))).scalar() or 0
        return n

    return dict(
        new_reports=count(NEW),
        being_handled=count(BEING_HANDLED),
        mine=count(BEING_HANDLED, viewer),
    )


# ------------------------------------------------------------ Admin actions

def _load(db: Session, report_id: int) -> List[Report]:
    """
    The report, or for a hazard the whole group it belongs to, without the reports the senders cancelled.
    The id of a hazard group is the id of its first report (see _anchors): if the sender cancelled that one but the
    hazard goes on, that id still stands for the group. A cancelled report that is not the group's id, and a group
    that is cancelled all through, are returned as they are, so the caller answers 409.
    """
    row = db.get(Report, report_id)
    if row is None:
        raise ReportError(404, "Report not found.")
    if row.kind != HAZARD:
        return [row]
    group = _hazard_group_of(db, row)
    live = [r for r in group if r.status != CANCELLED]
    if not live:
        return group
    if row.status == CANCELLED and row.id != _group_key(row):
        return [row]
    return live


def _require_open(rows: List[Report]) -> None:
    if rows[0].status not in OPEN:
        word = {FALSE: "marked false", CANCELLED: "cancelled by the sender"}.get(rows[0].status, "resolved")
        raise ReportError(409, f"This report was already {word}.")


def _target(rows: List[Report]) -> str:
    return f"report:{_group_key(rows[0])}"


def _answer(db: Session, rows: List[Report], viewer: str) -> dict:
    """The Admin item for what an action just changed."""
    if rows[0].kind != HAZARD:
        return _item(rows, viewer)
    key = _group_key(rows[0])
    return _item(rows, viewer, _anchors(db, {key: rows})[key], _gone_counts(db, [key]))


def take(db: Session, user: User, report_id: int, request: Optional[Request]) -> dict:
    """
    Take it: New -> Being handled, assigned to the caller. If another Admin is handling it, the caller takes it
    over (reassigned, and the audit detail says `taken_over_from`), so a report is never stuck on an Admin who
    went offline. A second tap by the same Admin does nothing. Only a closed report is refused (409).
    """
    rows = _load(db, report_id)
    _require_open(rows)
    first = rows[0]
    previous = None
    if first.status == BEING_HANDLED:
        if first.taken_by == user.name:  # a second tap: nothing to do
            return _answer(db, rows, user.name)
        previous = first.taken_by
    now = _now()
    for r in rows:
        r.status, r.taken_by, r.taken_at, r.updated_at = BEING_HANDLED, user.name, now, now
    detail = {"kind": first.kind}
    if previous is not None:
        detail["taken_over_from"] = previous
    audit.record(db, user, "report.take", target=_target(rows), detail=detail, request=request)
    db.commit()
    return _answer(db, rows, user.name)


def release(db: Session, user: User, report_id: int, request: Optional[Request]) -> dict:
    """
    Give a report back: Being handled -> New, nobody assigned. Any Admin can, also for a report another Admin
    took (the audit detail has `released_by` and `was_handled_by`). Safe to call twice: a report that is
    already New is returned as it is. A closed report cannot be released (409).
    """
    rows = _load(db, report_id)
    _require_open(rows)
    first = rows[0]
    if first.status == NEW:
        return _answer(db, rows, user.name)
    previous = first.taken_by
    now = _now()
    for r in rows:
        r.status, r.taken_by, r.taken_at, r.updated_at = NEW, None, None, now
    audit.record(
        db, user, "report.release", target=_target(rows),
        detail={"kind": first.kind, "released_by": user.name, "was_handled_by": previous}, request=request,
    )
    db.commit()
    return _answer(db, rows, user.name)


def resolve(db: Session, user: User, report_id: int, what_was_done: str, request: Optional[Request]) -> dict:
    rows = _load(db, report_id)
    _require_open(rows)
    now = _now()
    for r in rows:
        r.status, r.closed_by, r.closed_at, r.updated_at = RESOLVED, user.name, now, now
        r.resolution_note = what_was_done
    audit.record(db, user, "report.resolve", target=_target(rows),
                 detail={"kind": rows[0].kind, "what_was_done": what_was_done}, request=request)
    db.commit()
    return _answer(db, rows, user.name)


def mark_false(db: Session, user: User, report_id: int, reason: str, request: Optional[Request]) -> dict:
    """
    Closes the report as false. Every phone in it gets one false report. A phone
    that reaches FALSE_REPORTS_BEFORE_BLOCK false reports (counted over the
    reports still kept) is blocked from sending reports.
    """
    rows = _load(db, report_id)
    _require_open(rows)
    now = _now()
    for r in rows:
        r.status, r.closed_by, r.closed_at, r.updated_at = FALSE, user.name, now, now
        r.false_reason = reason
    audit.record(db, user, "report.mark_false", target=_target(rows),
                 detail={"kind": rows[0].kind, "reason": reason}, request=request)

    db.flush()  # the count below must see the rows just changed (the session does not autoflush)
    for phone in sorted({r.phone_hash for r in rows}):
        old_block = db.query(BlockedPhone).filter(BlockedPhone.phone_hash == phone).first()
        if old_block is not None and _block_expired(old_block, now):
            _forgive(db, phone, now - timedelta(seconds=1))  # its block ran out: a fresh count, this report included
            db.delete(old_block)
        db.flush()
        q = db.query(Report).filter(Report.phone_hash == phone, Report.status == FALSE)
        forgiven = db.get(ForgivenPhone, phone)
        if forgiven is not None:  # unblocked before: only false reports since then count
            q = q.filter(Report.closed_at >= forgiven.since)
        strikes = q.count()
        if strikes >= config.FALSE_REPORTS_BEFORE_BLOCK and not is_blocked(db, phone):
            block = BlockedPhone(phone_hash=phone, false_reports=strikes)
            db.add(block)
            db.flush()
            audit.record(db, user, "report.phone_blocked", target=f"blocked_phone:{block.id}",
                         detail={"false_reports": strikes, "after_report": rows[0].id}, request=request)
    db.commit()
    return _answer(db, rows, user.name)


def verify(db: Session, user: User, report_id: int, request: Optional[Request]) -> dict:
    rows = _load(db, report_id)
    if rows[0].kind != HAZARD:
        raise ReportError(422, "Only hazard reports can be verified.")
    _require_open(rows)
    if all(r.verified_at is not None for r in rows):  # a second tap: nothing to do
        return _answer(db, rows, user.name)
    now = _now()
    for r in rows:
        r.verified_by, r.verified_at, r.updated_at = user.name, now, now
    audit.record(db, user, "report.verify", target=_target(rows), detail={"reports": len(rows)}, request=request)
    db.commit()
    return _answer(db, rows, user.name)


# ------------------------------------------------------------ the sender cancels

def cancel(db: Session, phone_hash: str, report_id: int) -> dict:
    """
    The sender takes their own report back. Only the phone that sent it may: any other report, or one that does not
    exist, gives the same 404, so nobody can find out whether a report exists. Allowed only while the report is New
    (no Admin has taken it) and, for a hazard, not yet Verified; otherwise 409 with a plain message. Cancelling a
    report that is already cancelled is safe: nothing changes. The report becomes "cancelled": closed, not open, and
    never a false report. Nothing is written to the audit log (it records Admin actions, and the sender has no name).
    """
    row = db.get(Report, report_id)
    if row is None or row.phone_hash != phone_hash:
        raise ReportError(404, "Report not found.")
    if row.status == CANCELLED:
        return _my_view(db, row)
    if row.status in (RESOLVED, FALSE):
        raise ReportError(409, "This report is already closed.")
    if row.status == BEING_HANDLED:
        raise ReportError(409, "An Admin is already handling this. If you still need help, call 911.")
    if row.kind == HAZARD and any(r.verified_at is not None for r in _hazard_group_of(db, row) if r.status != CANCELLED):
        raise ReportError(409, 'This hazard is already verified. Use "It is gone" if it has been cleared.')
    now = _now()
    row.status, row.closed_by, row.closed_at, row.updated_at = CANCELLED, "sender", now, now
    db.commit()
    return _my_view(db, row)


def _my_view(db: Session, row: Report) -> dict:
    """The sender's view of one of their own reports (the same fields as reports_of_phone)."""
    groups = _open_hazard_groups(db)
    return _my_report(row, groups, _anchors(db, groups))


# ------------------------------------------------------------ upgrading an existing database

# Columns added after the reports table first shipped: name -> SQL type.
_ADDED_REPORT_COLUMNS = {"category": "VARCHAR(40)", "people": "INTEGER", "can_move": "VARCHAR"}


def upgrade_report_columns(engine) -> List[str]:
    """
    Base.metadata.create_all makes missing tables but never adds a column to one
    that exists. This adds the part 2b columns to a reports table made by part 2,
    keeping every row (old reports simply have no category). Does nothing on a
    new or already upgraded database. Returns the columns it added.
    """
    from sqlalchemy import inspect, text
    insp = inspect(engine)
    if not insp.has_table("reports"):
        return []
    have = {c["name"] for c in insp.get_columns("reports")}
    added = [name for name in _ADDED_REPORT_COLUMNS if name not in have]
    with engine.begin() as conn:
        for name in added:
            conn.execute(text(f"ALTER TABLE reports ADD COLUMN {name} {_ADDED_REPORT_COLUMNS[name]}"))
    return added


# ------------------------------------------------------------ deleting old reports

def purge_old_reports(db: Session, now: Optional[datetime] = None) -> int:
    """
    Delete reports sent more than REPORTS_KEEP_DAYS ago (open or closed). Blocked
    phones are kept: only the hashed ID and a count, and the block should
    outlive the reports. Returns how many reports were deleted and writes one
    audit entry (as "(system)") when it deleted any.
    """
    cutoff = (now or _now()) - timedelta(days=config.REPORTS_KEEP_DAYS)
    deleted = db.query(Report).filter(Report.created_at < cutoff).delete(synchronize_session=False)
    # "It is gone" flags of hazard groups that no longer have any report.
    alive = db.query(func.coalesce(Report.group_id, Report.id)).filter(Report.kind == HAZARD)
    db.query(HazardGoneFlag).filter(~HazardGoneFlag.group_id.in_(alive)).delete(synchronize_session=False)
    if deleted:
        audit.record(db, None, "report.purge", detail={"deleted": deleted, "older_than_days": config.REPORTS_KEEP_DAYS})
    db.commit()
    return deleted


def purge_on_startup() -> int:
    """Used when the server starts (see main.py). Never stops the server from starting."""
    db = SessionLocal()
    try:
        deleted = purge_old_reports(db)
        if deleted:
            print(f"Deleted {deleted} report(s) older than {config.REPORTS_KEEP_DAYS} days.")
        return deleted
    except Exception as e:  # noqa: BLE001
        db.rollback()
        print(f"Could not purge old reports: {e}")
        return 0
    finally:
        db.close()
