"""
Part 2 checks: help requests and hazard reports.

Run from the backend folder (needs `pip install -r requirements-dev.txt` once):

    py tests/test_reports.py

It uses its own temporary database, so typhoon.db is never touched. (pytest
also works: `py -m pytest tests/test_reports.py -q`, if you have it installed.)
"""
import json
import os
import sys
import tempfile
from datetime import timedelta
from pathlib import Path

# Must be set BEFORE the app is imported: own database, no limits in the way.
_tmp = tempfile.mkdtemp(prefix="silong-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp) / 'test.db'}"
os.environ["SIGNIN_IP_MAX_ATTEMPTS"] = "1000"
os.environ["REPORT_PHONE_COOLDOWN_SECONDS"] = "0"
os.environ["REPORT_PHONE_MAX"] = "1000"
os.environ["REPORT_IP_MAX"] = "1000"
os.environ["REPORT_READ_MAX"] = "1000"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.exc import IntegrityError  # noqa: E402

from app import accounts, config, report_service  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import AuditLog, BlockedPhone, HazardGoneFlag, Report  # noqa: E402
from app.rate_limit import read_limiter, report_limiter  # noqa: E402

client = TestClient(app)
PASSWORD = "correct horse 1"

# Two places in Batangas City, a bit more than 2 km apart.
HOME = (13.7565, 121.0583)
NEAR = (13.7610, 121.0583)  # about 500 m north of HOME
FAR = (13.7790, 121.0583)  # about 2.5 km north of HOME


def db_session():
    return SessionLocal()


def make_user(name):
    db = db_session()
    try:
        return accounts.create_user(db, name, PASSWORD, actor="test setup").id
    finally:
        db.close()


def auth(name):
    r = client.post("/api/auth/sign-in", json={"name": name, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


ADMIN_B = make_user("Rey Admin")
ADMIN_C = make_user("Ria Admin")
ADMIN = make_user("Admin Ana")
H_ADMIN_B, H_ADMIN_C, H_ADMIN = auth("Rey Admin"), auth("Ria Admin"), auth("Admin Ana")

_phones = iter(range(1, 10_000))


def new_phone():
    """A random-looking phone ID (16+ characters), different every call."""
    return f"phone-test-{next(_phones):08d}-abcdef"


def send(phone, kind, where=HOME, **extra):
    """Sends a report. A help request gets a contact and every report a category unless the test gives its own."""
    body = {"kind": kind, "category": "Trapped" if kind == "help" else "Flooded road",
            "latitude": where[0], "longitude": where[1], **extra}
    if kind == "help" and "contact" not in extra:
        body["contact"] = "0917 000 0000"
    body = {k: v for k, v in body.items() if v is not None}  # contact=None means "leave it out"
    return client.post("/api/reports", headers={"X-Phone-Id": phone}, json=body)


def nearby(where, phone=None):
    headers = {"X-Phone-Id": phone} if phone else {}
    r = client.get("/api/hazards/nearby", params={"latitude": where[0], "longitude": where[1]}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def mine(phone):
    r = client.get("/api/reports/mine", headers={"X-Phone-Id": phone})
    assert r.status_code == 200, r.text
    return r.json()


def staff_list(headers=H_ADMIN_B, **params):
    r = client.get("/api/admin/reports", headers=headers, params=params)
    assert r.status_code == 200, r.text
    return r.json()


def audit_actions():
    db = db_session()
    try:
        return [(a.actor_name, a.action, a.target) for a in db.query(AuditLog).order_by(AuditLog.id).all()]
    finally:
        db.close()


def set_created_at(report_id, days_ago):
    db = db_session()
    try:
        row = db.get(Report, report_id)
        row.created_at = report_service._now() - timedelta(days=days_ago)
        db.commit()
    finally:
        db.close()


# --------------------------------------------------------------------------- sending

def test_help_request_is_sent_and_the_sender_sees_status_only():
    phone = new_phone()
    r = send(phone, "help", contact="0917 123 4567", note="Water is rising, two kids")
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "new" and r.json()["label"] == "New"
    mine_now = mine(phone)
    assert len(mine_now) == 1 and mine_now[0]["kind"] == "help" and mine_now[0]["label"] == "New"
    # The sender's own view carries no contact, no handler, no reason.
    assert not ({"contact", "contacts", "taken_by", "closed_by", "false_reason", "resolution_note"} & set(mine_now[0]))


def test_no_name_no_photo_nothing_extra_is_accepted():
    phone = new_phone()
    for extra in ({"name": "Juan"}, {"photo": "data:image/png;base64,AAAA"}, {"phone_id": phone}):
        r = send(phone, "help", **extra)
        assert r.status_code == 422, f"{extra} gave {r.status_code}"
    assert mine(phone) == []


def test_phone_id_is_required_and_checked():
    body = {"kind": "help", "category": "Trapped", "contact": "0917 000 0000", "latitude": HOME[0], "longitude": HOME[1]}
    assert client.post("/api/reports", json=body).status_code == 400
    assert client.post("/api/reports", json=body, headers={"X-Phone-Id": "short"}).status_code == 400
    assert client.post("/api/reports", json=body, headers={"X-Phone-Id": "has spaces in it, not allowed!!"}).status_code == 400
    assert client.get("/api/reports/mine").status_code == 400


def test_location_must_be_in_the_city_and_text_is_limited():
    phone = new_phone()
    assert send(phone, "help", where=(14.5995, 120.9842)).status_code == 422  # Manila
    assert send(phone, "help", note="x" * (config.REPORT_NOTE_MAX + 1)).status_code == 422
    assert send(phone, "help", contact="9" * (config.REPORT_CONTACT_MAX + 1)).status_code == 422
    assert send(phone, "teapot").status_code == 422
    assert client.post("/api/reports", headers={"X-Phone-Id": phone}, content='{"kind":"help","category":"x","contact":"1","latitude":NaN,"longitude":121}').status_code == 422
    assert mine(phone) == []


def test_phone_id_is_stored_hashed_and_ip_is_hashed():
    phone = new_phone()
    send(phone, "help", contact="0917 000 1111")
    db = db_session()
    try:
        row = db.query(Report).filter(Report.phone_hash == report_service.hash_phone_id(phone)).one()
        assert row.phone_hash != phone and phone not in row.phone_hash
        assert row.ip_hash and "testclient" not in row.ip_hash
        # The hash is stable (same ID, same hash), so "my reports" survives a restart.
        assert report_service.hash_phone_id(phone) == row.phone_hash
    finally:
        db.close()


# --------------------------------------------------------------------------- help is never public

def test_help_request_is_invisible_to_the_public():
    phone, other = new_phone(), new_phone()
    secret_contact, secret_note = "0999 SECRET 777", "SECRETNOTE basement"
    r = send(phone, "help", contact=secret_contact, note=secret_note)
    assert r.status_code == 201

    # Not in the nearby hazards, at the spot or anywhere else, with or without a phone ID.
    for where in (HOME, NEAR, FAR):
        assert nearby(where) == [] and nearby(where, other) == []
    # Not in another phone's own reports.
    assert mine(other) == []
    # Not in anything else the public can read.
    public = [
        client.get("/api/facilities").text,
        client.get("/api/evacuation-centers/removed").text,
        json.dumps(nearby(HOME)),
        json.dumps(mine(other)),
    ]
    for text in public:
        assert secret_contact not in text and secret_note not in text
    # And the Admin list is closed to the public.
    assert client.get("/api/admin/reports").status_code == 401
    # Admins do see it, with the exact location and the contact.
    items = [i for i in staff_list()["items"] if secret_contact in i["contacts"]]
    assert len(items) == 1 and items[0]["kind"] == "help"
    assert items[0]["latitude"] == HOME[0] and items[0]["longitude"] == HOME[1]


# --------------------------------------------------------------------------- hazards

def _clean_slate_hazards():
    """Close every open hazard so each hazard check starts with no hazards around."""
    for item in staff_list(kind="hazard")["items"]:
        client.post(f"/api/admin/reports/{item['id']}/resolve", headers=H_ADMIN_B, json={"what_was_done": "test clean-up"})
    assert nearby(HOME) == []


def test_hazard_is_hidden_beyond_one_km_and_shows_only_an_approximate_spot():
    _clean_slate_hazards()
    phones = [new_phone() for _ in range(3)]
    for p in phones:
        assert send(p, "hazard", where=HOME, note="Fallen tree HIDDENDETAIL", contact="0917 HIDDENCONTACT").status_code == 201
    assert config.NEAR_ME_KM == 1

    close = nearby(NEAR)  # about 500 m away
    assert len(close) == 1
    spot = close[0]
    assert set(spot) == {"id", "latitude", "longitude", "status", "label", "category", "report_count", "last_reported_at"}  # category is the only detail
    assert spot["category"] == "Flooded road"
    assert spot["status"] == "unconfirmed"
    # Approximate: not the exact point, but still close to it.
    assert (spot["latitude"], spot["longitude"]) != HOME
    assert abs(spot["latitude"] - HOME[0]) < 0.003 and abs(spot["longitude"] - HOME[1]) < 0.003
    assert "HIDDENDETAIL" not in json.dumps(close) and "HIDDENCONTACT" not in json.dumps(close)
    # Asking again gives the same spot (the error cannot be averaged away).
    assert nearby(NEAR) == close

    assert nearby(FAR) == []  # about 2.5 km away: hidden
    # The range is a setting.
    old = config.NEAR_ME_KM
    config.NEAR_ME_KM = 3
    try:
        assert len(nearby(FAR)) == 1
    finally:
        config.NEAR_ME_KM = old
    assert nearby(FAR) == []


def test_unconfirmed_needs_three_different_phones_not_three_reports_from_one():
    _clean_slate_hazards()
    a, b, c = new_phone(), new_phone(), new_phone()

    # One phone sends the same hazard three times: still one phone, nothing public.
    first = send(a, "hazard")
    assert first.status_code == 201
    for _ in range(2):
        again = send(a, "hazard")
        assert again.status_code == 200 and again.json()["id"] == first.json()["id"]  # same report, not a new one
    assert nearby(HOME) == []
    item = staff_list(kind="hazard")["items"][0]
    assert item["phones"] == 1 and item["report_count"] == 1 and item["hazard_state"] == "pending"

    # A second different phone: still hidden.
    assert send(b, "hazard", where=(HOME[0] + 0.0003, HOME[1])).status_code == 201  # ~33 m away: same hazard
    assert nearby(HOME) == []
    assert staff_list(kind="hazard")["items"][0]["phones"] == 2

    # The third different phone: Unconfirmed.
    assert send(c, "hazard").status_code == 201
    spots = nearby(HOME)
    assert len(spots) == 1 and spots[0]["status"] == "unconfirmed" and spots[0]["label"] == "Unconfirmed"
    items = staff_list(kind="hazard")["items"]
    assert len(items) == 1 and items[0]["phones"] == 3 and items[0]["hazard_state"] == "unconfirmed"

    # A hazard far from the first one is a different hazard (counts separately).
    d = new_phone()
    assert send(d, "hazard", where=FAR).status_code == 201
    assert len(staff_list(kind="hazard")["items"]) == 2
    assert nearby(FAR) == []  # one phone only

    # The setting is respected.
    old = config.HAZARD_UNCONFIRMED_PHONES
    config.HAZARD_UNCONFIRMED_PHONES = 4
    try:
        assert nearby(HOME) == []
    finally:
        config.HAZARD_UNCONFIRMED_PHONES = old
    assert len(nearby(HOME)) == 1


def test_hazard_state_counts_different_phones_not_rows():
    """The rule itself, with rows the API would never create: 3 reports, 1 phone is not enough."""
    now = report_service._now()

    def row(phone, verified=False):
        return Report(kind="hazard", phone_hash=phone, ip_hash="x", latitude=HOME[0], longitude=HOME[1],
                      status="new", created_at=now, updated_at=now, verified_at=now if verified else None)

    assert report_service.hazard_state([row("a"), row("a"), row("a")]) == "pending"
    assert report_service.hazard_state([row("a"), row("a"), row("b")]) == "pending"
    assert report_service.hazard_state([row("a"), row("b"), row("c")]) == "unconfirmed"
    assert report_service.hazard_state([row("a")] + [row("b", verified=True)]) == "verified"
    assert report_service.hazard_state([row("a", verified=True)]) == "verified"


def test_an_admin_verifies_a_hazard_and_the_public_sees_verified():
    _clean_slate_hazards()
    phone = new_phone()
    assert send(phone, "hazard").status_code == 201
    assert nearby(HOME) == []  # one phone, not verified: hidden
    item = staff_list(kind="hazard")["items"][0]

    r = client.post(f"/api/admin/reports/{item['id']}/verify", headers=H_ADMIN_B)
    assert r.status_code == 200 and r.json()["verified"] and r.json()["hazard_state"] == "verified"
    assert r.json()["verified_by"] == "Rey Admin"

    spots = nearby(HOME)
    assert len(spots) == 1 and spots[0]["status"] == "verified" and spots[0]["label"] == "Verified"
    # A second tap changes nothing and adds no second audit entry.
    before = audit_actions().count(("Rey Admin", "report.verify", f"report:{item['id']}"))
    assert client.post(f"/api/admin/reports/{item['id']}/verify", headers=H_ADMIN_B).status_code == 200
    assert audit_actions().count(("Rey Admin", "report.verify", f"report:{item['id']}")) == before == 1
    # A later report joins the verified hazard and stays verified.
    assert send(new_phone(), "hazard").status_code == 201
    assert staff_list(kind="hazard")["items"][0]["report_count"] == 2
    assert nearby(HOME)[0]["status"] == "verified"
    # A second Admin can verify too (checked on a fresh hazard).
    far_phone = new_phone()
    send(far_phone, "hazard", where=FAR)
    far_item = next(i for i in staff_list(kind="hazard")["items"] if i["latitude"] == FAR[0])
    assert client.post(f"/api/admin/reports/{far_item['id']}/verify", headers=H_ADMIN).status_code == 200
    assert nearby(FAR)[0]["status"] == "verified"


def test_only_hazards_can_be_verified():
    phone = new_phone()
    rid = send(phone, "help").json()["id"]
    assert client.post(f"/api/admin/reports/{rid}/verify", headers=H_ADMIN_B).status_code == 422


def test_my_reports_tell_which_public_hazard_a_report_belongs_to():
    _clean_slate_hazards()
    a, b, c = new_phone(), new_phone(), new_phone()
    assert send(a, "hazard").status_code == 201
    assert send(b, "hazard").status_code == 201  # joins the same hazard
    help_id = send(c, "help").json()["id"]
    item = staff_list(kind="hazard")["items"][0]
    assert client.post(f"/api/admin/reports/{item['id']}/verify", headers=H_ADMIN_B).status_code == 200
    spots = nearby(HOME)
    assert len(spots) == 1
    ha, hb = mine(a)[0]["hazard_id"], mine(b)[0]["hazard_id"]
    assert ha is not None and ha == hb == spots[0]["id"]  # both senders get the id the public sees
    assert mine(c)[0]["id"] == help_id and mine(c)[0]["hazard_id"] is None  # a help request has none
    r = client.post(f"/api/admin/reports/{item['id']}/resolve", headers=H_ADMIN_B, json={"what_was_done": "Cleared"})
    assert r.status_code == 200
    assert mine(a)[0]["hazard_id"] is None and mine(b)[0]["hazard_id"] is None  # resolved: no public hazard any more


def test_a_resolved_hazard_leaves_the_public_view_and_a_new_report_starts_a_new_one():
    _clean_slate_hazards()
    phones = [new_phone() for _ in range(3)]
    for p in phones:
        send(p, "hazard")
    assert len(nearby(HOME)) == 1
    item = staff_list(kind="hazard")["items"][0]
    r = client.post(f"/api/admin/reports/{item['id']}/resolve", headers=H_ADMIN_B, json={"what_was_done": "Tree cleared"})
    assert r.status_code == 200
    assert nearby(HOME) == []
    # The same phone can report it again later: it is a new hazard, not the closed one.
    again = send(phones[0], "hazard")
    assert again.status_code == 201 and again.json()["id"] != item["id"]
    assert nearby(HOME) == []  # one phone again


def test_verified_hazards_route_lists_every_verified_hazard_anywhere_in_the_city():
    _clean_slate_hazards()
    spot_a = HOME                 # Verified
    spot_b = (13.8100, 121.0583)  # Verified, about 6 km north of A, still inside Batangas City
    spot_u = (13.7000, 121.0583)  # Unconfirmed (3 different phones)
    spot_p = (13.8300, 121.1000)  # Pending (1 phone, not verified)
    spot_r = (13.6500, 121.1000)  # Verified, then resolved by an Admin
    assert report_service.distance_m(spot_a[0], spot_a[1], spot_b[0], spot_b[1]) > 5000

    def hazard_id_at(where):
        return next(i["id"] for i in staff_list(kind="hazard")["items"] if i["latitude"] == where[0] and i["longitude"] == where[1])

    for where in (spot_a, spot_b, spot_p, spot_r):
        assert send(new_phone(), "hazard", where=where, note="Tree HIDDENDETAIL", contact="0917 HIDDENCONTACT").status_code == 201
    for _ in range(3):
        assert send(new_phone(), "hazard", where=spot_u).status_code == 201
    id_a, id_b, id_r = hazard_id_at(spot_a), hazard_id_at(spot_b), hazard_id_at(spot_r)
    for hid in (id_a, id_b, id_r):
        assert client.post(f"/api/admin/reports/{hid}/verify", headers=H_ADMIN_B).status_code == 200
    assert client.post(f"/api/admin/reports/{id_r}/resolve", headers=H_ADMIN_B, json={"what_was_done": "Cleared"}).status_code == 200

    r = client.get("/api/hazards/verified")
    assert r.status_code == 200, r.text
    spots = r.json()
    assert [h["id"] for h in spots] == sorted([id_a, id_b])  # exactly the two Verified ones, by id
    assert id_r not in [h["id"] for h in spots]

    # The ids are the ones /api/hazards/nearby gives.
    assert [h["id"] for h in nearby(spot_a)] == [id_a]
    assert [h["id"] for h in nearby(spot_b)] == [id_b]
    assert nearby(spot_a)[0]["id"] == next(h for h in spots if h["id"] == id_a)["id"]
    assert nearby(spot_b)[0]["id"] == next(h for h in spots if h["id"] == id_b)["id"]

    by_id = {h["id"]: h for h in spots}
    assert all(h["status"] == "verified" and h["label"] == "Verified" for h in spots)
    # The approximate spot, not the real coordinates (the same as nearby gives).
    for hid, real in ((id_a, spot_a), (id_b, spot_b)):
        h = by_id[hid]
        assert (h["latitude"], h["longitude"]) != real
        assert (h["latitude"], h["longitude"]) == report_service.approximate(*real)
        assert abs(h["latitude"] - real[0]) < 0.003 and abs(h["longitude"] - real[1]) < 0.003
    assert [h for h in nearby(spot_a)] == [by_id[id_a]]
    assert all(set(h) == {"id", "latitude", "longitude", "status", "label", "category", "report_count", "last_reported_at"} for h in spots)
    assert "HIDDENDETAIL" not in json.dumps(spots) and "HIDDENCONTACT" not in json.dumps(spots)

    # The same answer with no header and with a valid phone ID.
    assert client.get("/api/hazards/verified", headers={"X-Phone-Id": new_phone()}).json() == spots

    # /api/hazards/nearby is unchanged: still the 1 km range, still Unconfirmed and Verified.
    assert config.NEAR_ME_KM == 1
    assert nearby(spot_a) != [] and nearby(FAR) == []
    assert [h["status"] for h in nearby(spot_u)] == ["unconfirmed"]
    assert nearby(spot_p) == [] and nearby(spot_r) == []


def test_verified_hazards_route_has_the_same_read_limit_as_nearby():
    old = config.REPORT_READ_MAX
    config.REPORT_READ_MAX = 3
    read_limiter.reset()
    try:
        p = new_phone()
        codes = [client.get("/api/hazards/verified", headers={"X-Phone-Id": p}).status_code for _ in range(4)]
        assert codes == [200, 200, 200, 429], codes
    finally:
        config.REPORT_READ_MAX = old
        read_limiter.reset()


# --------------------------------------------------------------------------- the sender cancels

def cancel(phone, report_id):
    return client.post(f"/api/reports/{report_id}/cancel", headers={"X-Phone-Id": phone})


def admin_post(report_id, action, **body):
    return client.post(f"/api/admin/reports/{report_id}/{action}", headers=H_ADMIN_B, json=body or None)


def _close_everything_open():
    for item in staff_list()["items"]:
        admin_post(item["id"], "resolve", what_was_done="test clean-up")
    assert staff_list()["items"] == []


def _db_row(report_id):
    db = db_session()
    try:
        row = db.get(Report, report_id)
        db.expunge(row)
        return row
    finally:
        db.close()


def test_a_sender_cancels_their_own_new_help_request():
    _close_everything_open()
    phone = new_phone()
    rid = send(phone, "help").json()["id"]
    assert staff_list()["has_new_help"] is True
    r = cancel(phone, rid)
    assert r.status_code == 200, r.text
    assert r.json()["id"] == rid and r.json()["status"] == "cancelled" and r.json()["label"] == "Cancelled"
    assert set(r.json()) == {"id", "kind", "status", "label", "message"}  # no hash, no spot, no Admin name
    row = _db_row(rid)
    assert row.status == "cancelled" and row.closed_by == "sender" and row.closed_at is not None
    assert row.false_reason is None and row.resolution_note is None
    queue = staff_list()
    assert queue["has_new_help"] is False and queue["new_help_count"] == 0 and queue["items"] == []  # left the New queue
    assert [i["id"] for i in staff_list(status="new")["items"]] == []
    mine_now = mine(phone)
    assert mine_now[0]["id"] == rid and mine_now[0]["status"] == "cancelled" and mine_now[0]["label"] == "Cancelled"
    assert mine_now[0]["hazard_id"] is None
    summary = client.get("/api/admin/summary", headers=H_ADMIN_B).json()
    assert summary["new_reports"] == 0 and summary["being_handled"] == 0


def test_a_sender_cancels_their_own_new_hazard_and_it_is_not_a_false_report():
    _clean_slate_hazards()
    phone = new_phone()
    rid = send(phone, "hazard").json()["id"]
    r = cancel(phone, rid)
    assert r.status_code == 200 and r.json()["status"] == "cancelled" and r.json()["kind"] == "hazard"
    assert mine(phone)[0]["status"] == "cancelled" and mine(phone)[0]["hazard_id"] is None
    assert staff_list(kind="hazard")["items"] == []
    # Never a false report: no strike, and cancelling again and again never blocks the phone.
    db = db_session()
    try:
        assert db.query(Report).filter(Report.phone_hash == report_service.hash_phone_id(phone), Report.status == "false").count() == 0
    finally:
        db.close()
    for _ in range(report_service.config.FALSE_REPORTS_BEFORE_BLOCK + 1):
        again = send(phone, "help")
        assert again.status_code == 201, again.text
        assert cancel(phone, again.json()["id"]).status_code == 200
    assert not _blocked(phone)
    assert send(phone, "help").status_code == 201


def test_someone_elses_or_a_missing_report_gives_the_same_404():
    mine_phone, other = new_phone(), new_phone()
    rid = send(mine_phone, "help").json()["id"]
    theirs = cancel(other, rid)
    missing = cancel(other, 99_999_999)
    assert theirs.status_code == missing.status_code == 404
    assert theirs.json() == missing.json() and theirs.headers["content-type"] == missing.headers["content-type"]
    assert cancel(mine_phone, 99_999_999).json() == theirs.json()  # the same words for the owner's own missing ID
    assert _db_row(rid).status == "new"  # nothing changed
    assert mine(mine_phone)[0]["status"] == "new"
    # A phone ID is required, like /mine.
    assert client.post(f"/api/reports/{rid}/cancel").status_code == 400
    assert client.post(f"/api/reports/{rid}/cancel", headers={"X-Phone-Id": "short"}).status_code == 400
    # An Admin token is not a phone ID.
    assert client.post(f"/api/reports/{rid}/cancel", headers=H_ADMIN_B).status_code == 400


def test_cancel_is_refused_while_being_handled_when_verified_and_when_closed():
    _clean_slate_hazards()
    phone = new_phone()
    rid = send(phone, "help").json()["id"]
    assert admin_post(rid, "take").status_code == 200
    r = cancel(phone, rid)
    assert r.status_code == 409 and r.json()["detail"] == "An Admin is already handling this. If you still need help, call 911."
    assert _db_row(rid).status == "being_handled" and mine(phone)[0]["status"] == "being_handled"
    assert admin_post(rid, "release").status_code == 200  # given back: New again, so it can be cancelled
    assert cancel(phone, rid).status_code == 200

    # A Verified hazard.
    a, b = new_phone(), new_phone()
    ha = send(a, "hazard").json()["id"]
    send(b, "hazard")
    assert admin_post(ha, "verify").status_code == 200
    for p, report in ((a, ha), (b, mine(b)[0]["id"])):  # both senders, the first and the one that joined
        r = cancel(p, report)
        assert r.status_code == 409 and r.json()["detail"] == 'This hazard is already verified. Use "It is gone" if it has been cleared.'
    assert [h["id"] for h in client.get("/api/hazards/verified").json()] == [ha]
    assert mine(a)[0]["verified"] is True and mine(a)[0]["status"] == "new"

    # Already closed: resolved, and marked false.
    assert admin_post(ha, "resolve", what_was_done="Cleared").status_code == 200
    r = cancel(a, ha)
    assert r.status_code == 409 and "already closed" in r.json()["detail"]
    c = new_phone()
    hid = send(c, "help").json()["id"]
    assert admin_post(hid, "mark-false", reason="Not real").status_code == 200
    r = cancel(c, hid)
    assert r.status_code == 409 and "already closed" in r.json()["detail"]
    assert mine(c)[0]["status"] == "resolved"  # still told only "Resolved"


def test_cancelling_twice_is_safe():
    phone = new_phone()
    rid = send(phone, "help").json()["id"]
    first = cancel(phone, rid)
    before = _db_row(rid)
    second = cancel(phone, rid)
    assert first.status_code == second.status_code == 200 and first.json() == second.json()
    after = _db_row(rid)
    assert (after.status, after.closed_at, after.closed_by, after.updated_at) == (before.status, before.closed_at, before.closed_by, before.updated_at)


def test_a_cancelled_hazard_report_stops_counting_toward_the_three_phones():
    _clean_slate_hazards()
    a, b, c = new_phone(), new_phone(), new_phone()
    ra = send(a, "hazard").json()["id"]
    send(b, "hazard")
    send(c, "hazard")
    assert len(nearby(HOME)) == 1  # three phones: Unconfirmed
    assert cancel(b, mine(b)[0]["id"]).status_code == 200
    assert nearby(HOME) == []  # two phones left: not public any more
    item = staff_list(kind="hazard")["items"][0]
    assert item["phones"] == 2 and item["report_count"] == 2 and item["hazard_state"] == "pending"
    d = new_phone()
    send(d, "hazard")  # a new phone joins the same hazard: three live phones again
    spots = nearby(HOME)
    assert len(spots) == 1 and spots[0]["id"] == ra and spots[0]["report_count"] == 3
    # The phone that cancelled can report the same hazard again: a new report, not the cancelled one.
    again = send(b, "hazard")
    assert again.status_code == 201 and again.json()["id"] != mine(b)[-1]["id"]
    assert nearby(HOME)[0]["report_count"] == 4


def test_cancelling_the_first_report_of_a_hazard_keeps_the_public_id_the_spot_and_the_verified_mark():
    _clean_slate_hazards()
    a, b, c, d = new_phone(), new_phone(), new_phone(), new_phone()
    ra = send(a, "hazard", where=HOME, note="first").json()["id"]
    for p in (b, c, d):
        send(p, "hazard", where=(HOME[0] + 0.0004, HOME[1]))  # about 45 m away: joins the same hazard
    before = nearby(HOME)
    assert len(before) == 1 and before[0]["id"] == ra
    assert cancel(a, ra).status_code == 200  # the FIRST report; its row id is the group id
    after = nearby(HOME)
    assert len(after) == 1
    assert after[0]["id"] == before[0]["id"] == ra  # the same hazard
    assert (after[0]["latitude"], after[0]["longitude"], after[0]["category"]) == (before[0]["latitude"], before[0]["longitude"], before[0]["category"])
    assert after[0]["report_count"] == 3 and after[0]["status"] == "unconfirmed"
    # ids agree everywhere: nearby, /mine of every live sender, the Admin list.
    assert {mine(p)[0]["hazard_id"] for p in (b, c, d)} == {ra}
    assert mine(a)[0]["status"] == "cancelled" and mine(a)[0]["hazard_id"] is None
    items = staff_list(kind="hazard")["items"]
    assert [i["id"] for i in items] == [ra] and items[0]["phones"] == 3 and items[0]["report_count"] == 3
    assert "first" not in items[0]["notes"]  # the cancelled report's note is not shown any more
    # No second line for the cancelled report, whichever status is asked for.
    for params in ({"status": "resolved"}, {"include_closed": "true"}, {"status": "all"}):
        got = [(i["id"], i["status"]) for i in staff_list(kind="hazard", **params)["items"] if i["id"] == ra]
        assert got == ([] if params == {"status": "resolved"} else [(ra, "new")]), (params, got)
    # An Admin verifies it by that id: the mark is on the live reports and the public sees Verified, same id.
    assert admin_post(ra, "verify").status_code == 200
    assert [(h["id"], h["status"]) for h in nearby(HOME)] == [(ra, "verified")]
    assert [h["id"] for h in client.get("/api/hazards/verified").json()] == [ra]
    assert _db_row(ra).verified_at is None and _db_row(ra).status == "cancelled"  # the cancelled row was not touched
    assert mine(b)[0]["verified"] is True
    # A later report joins it and carries the Verified mark; the id does not move.
    e = new_phone()
    send(e, "hazard", where=HOME)
    assert [(h["id"], h["status"], h["report_count"]) for h in nearby(HOME)] == [(ra, "verified", 4)]
    assert mine(e)[0]["hazard_id"] == ra and mine(e)[0]["verified"] is True
    # Marking it false strikes only the live phones, never the sender who cancelled.
    assert admin_post(ra, "mark-false", reason="Not a hazard").status_code == 200
    db = db_session()
    try:
        assert db.query(Report).filter(Report.phone_hash == report_service.hash_phone_id(a), Report.status == "false").count() == 0
        assert db.query(Report).filter(Report.phone_hash == report_service.hash_phone_id(b), Report.status == "false").count() == 1
    finally:
        db.close()
    assert _db_row(ra).status == "cancelled" and nearby(HOME) == []


def test_the_admin_list_shows_a_cancelled_report_only_when_closed_ones_are_asked_for():
    _close_everything_open()
    phone = new_phone()
    rid = send(phone, "help").json()["id"]
    hz = send(phone, "hazard", where=FAR).json()["id"]
    cancel(phone, rid)
    cancel(phone, hz)
    assert staff_list()["items"] == []
    for params in ({"include_closed": "true"}, {"status": "resolved"}, {"status": "all"}):
        got = {i["id"]: i["status"] for i in staff_list(**params)["items"] if i["id"] in (rid, hz)}
        assert got == {rid: "cancelled", hz: "cancelled"}, (params, got)
    for params in ({"status": "new"}, {"status": "handling"}):
        assert staff_list(**params)["items"] == [], params
    item = next(i for i in staff_list(status="resolved")["items"] if i["id"] == rid)
    assert item["closed_by"] == "sender" and item["is_new_help"] is False and item["taken_by"] is None
    assert item["false_reason"] is None and item["resolution_note"] is None
    # A polling screen sees the cancel as a change: it gets the item with its new status.
    since = _db_row(rid).updated_at - timedelta(seconds=1)
    got = {i["id"]: i["status"] for i in client.get("/api/admin/reports", headers=H_ADMIN_B, params={"since": since.isoformat()}).json()["items"]}
    assert got.get(rid) == "cancelled"
    # Handled today and the badge numbers ignore it.
    assert client.get("/api/admin/summary", headers=H_ADMIN_B).json()["new_reports"] == 0
    assert client.get("/api/admin/me/activity", headers=H_ADMIN_B).status_code == 200


def test_admin_actions_on_a_cancelled_report_give_409():
    _clean_slate_hazards()
    phone = new_phone()
    help_id = send(phone, "help").json()["id"]
    hazard_id = send(phone, "hazard").json()["id"]
    cancel(phone, help_id)
    cancel(phone, hazard_id)
    for rid in (help_id, hazard_id):
        for action, body in (("take", {}), ("release", {}), ("resolve", {"what_was_done": "done now"}),
                             ("mark-false", {"reason": "not real"}), ("verify", {})):
            r = client.post(f"/api/admin/reports/{rid}/{action}", headers=H_ADMIN_B, json=body or None)
            expected = 422 if (action == "verify" and rid == help_id) else 409
            assert r.status_code == expected, (rid, action, r.status_code, r.text)
            if expected == 409:
                assert "cancelled" in r.json()["detail"]
    assert _db_row(help_id).status == "cancelled" and _db_row(hazard_id).status == "cancelled"
    assert mine(phone)[0]["status"] == "cancelled"  # the sender still sees Cancelled


def test_a_cancelled_report_is_purged_like_any_other():
    phone = new_phone()
    rid = send(phone, "help").json()["id"]
    cancel(phone, rid)
    set_created_at(rid, config.REPORTS_KEEP_DAYS + 1)
    db = db_session()
    try:
        assert report_service.purge_old_reports(db) >= 1
    finally:
        db.close()
    assert mine(phone) == [] and cancel(phone, rid).status_code == 404


def test_cancel_has_the_same_read_limit_as_mine():
    phone = new_phone()
    ids = [send(phone, "help").json()["id"] for _ in range(4)]
    old = config.REPORT_READ_MAX
    config.REPORT_READ_MAX = 3
    read_limiter.reset()
    try:
        codes = [cancel(phone, i).status_code for i in ids]
        assert codes == [200, 200, 200, 429], codes
        assert cancel(phone, ids[3]).headers.get("retry-after")
    finally:
        config.REPORT_READ_MAX = old
        read_limiter.reset()


# --------------------------------------------------------------------------- "It is gone"

GONE_POSITION = (13.7587654, 121.0576543)  # a person's position near HOME; no report is ever sent from here


def gone(phone, hazard_id, where=GONE_POSITION, **extra):
    body = {"latitude": where[0], "longitude": where[1], **extra}
    return client.post(f"/api/hazards/{hazard_id}/gone", headers={"X-Phone-Id": phone}, json=body)


def make_hazard(where=HOME, phones=3, verify=False):
    """Sends hazard reports from `phones` different phones about one spot; returns the public hazard id."""
    for _ in range(phones):
        assert send(new_phone(), "hazard", where=where).status_code == 201
    hid = next(i["id"] for i in staff_list(kind="hazard")["items"] if (i["latitude"], i["longitude"]) == where)
    if verify:
        assert admin_post(hid, "verify").status_code == 200
    return hid


def flag_rows(hazard_id=None):
    db = db_session()
    try:
        q = db.query(HazardGoneFlag)
        if hazard_id is not None:
            q = q.filter(HazardGoneFlag.group_id == hazard_id)
        return q.count()
    finally:
        db.close()


def admin_line(hazard_id, **params):
    return next(i for i in staff_list(**params)["items"] if i["id"] == hazard_id)


def test_gone_from_too_far_away_is_refused_with_a_plain_message():
    _clean_slate_hazards()
    hid = make_hazard()
    r = gone(new_phone(), hid, where=FAR)
    assert r.status_code == 403 and r.json()["detail"] == "You need to be near this hazard to say it is gone."
    assert flag_rows(hid) == 0
    # the distance is measured to the APPROXIMATE spot, like /api/hazards/nearby: the two always agree
    a = report_service.approximate(*HOME)
    for where in (NEAR, FAR, (13.7700, 121.0583), (13.7650, 121.0583)):
        in_range = any(h["id"] == hid for h in nearby(where))
        assert (gone(new_phone(), hid, where=where).status_code == 200) == in_range, where
    assert a != HOME


def test_gone_works_near_an_unconfirmed_and_a_verified_hazard_and_changes_nothing_public():
    _clean_slate_hazards()
    unconfirmed = make_hazard(HOME)
    verified = make_hazard((13.7600, 121.0583), verify=True)
    before_nearby, before_verified = nearby(HOME), client.get("/api/hazards/verified").json()
    assert {h["status"] for h in before_nearby} == {"unconfirmed", "verified"}
    for hid in (unconfirmed, verified):
        r = gone(new_phone(), hid)
        assert r.status_code == 200 and r.json() == {"ok": True}
    # the hazards stay on the public map exactly as before (same spot, status, report_count, last_reported_at)
    assert nearby(HOME) == before_nearby
    assert client.get("/api/hazards/verified").json() == before_verified
    # and nothing about them changed for the Admins either: still open, same state
    assert admin_line(unconfirmed)["status"] == "new" and admin_line(unconfirmed)["hazard_state"] == "unconfirmed"
    assert admin_line(verified)["verified"] is True


def test_the_position_of_a_gone_flag_is_not_stored_anywhere():
    import sqlite3
    _clean_slate_hazards()
    hid = make_hazard()
    assert gone(new_phone(), hid).status_code == 200
    assert {c.name for c in HazardGoneFlag.__table__.columns} == {"id", "group_id", "phone_hash", "created_at"}
    con = sqlite3.connect(Path(_tmp) / "test.db")
    try:
        cols = {row[1] for row in con.execute("PRAGMA table_info(hazard_gone_flags)")}
        assert cols == {"id", "group_id", "phone_hash", "created_at"}, cols
        dump = "\n".join(con.iterdump())
    finally:
        con.close()
    assert str(GONE_POSITION[0]) not in dump and str(GONE_POSITION[1]) not in dump
    assert "13.75876" not in dump and "121.05765" not in dump


def test_one_phone_flagging_twice_counts_once_and_two_phones_make_may_be_gone():
    _clean_slate_hazards()
    assert config.GONE_FLAGS_TO_REVIEW == 2
    hid = make_hazard()
    assert admin_line(hid)["gone_reports"] == 0 and admin_line(hid)["may_be_gone"] is False
    p1, p2 = new_phone(), new_phone()
    assert gone(p1, hid).status_code == 200
    assert gone(p1, hid).status_code == 200 and gone(p1, hid).json() == {"ok": True}  # again is safe, no change
    assert flag_rows(hid) == 1
    line = admin_line(hid)
    assert line["gone_reports"] == 1 and line["may_be_gone"] is False
    assert gone(p2, hid).status_code == 200
    line = admin_line(hid)
    assert line["gone_reports"] == 2 and line["may_be_gone"] is True
    # the setting decides
    old = config.GONE_FLAGS_TO_REVIEW
    config.GONE_FLAGS_TO_REVIEW = 3
    try:
        assert admin_line(hid)["may_be_gone"] is False
    finally:
        config.GONE_FLAGS_TO_REVIEW = old
    # the same pair is unique in the table itself
    db = db_session()
    try:
        db.add(HazardGoneFlag(group_id=hid, phone_hash=report_service.hash_phone_id(p1)))
        try:
            db.commit()
            raise AssertionError("a second flag of the same phone for the same hazard was accepted")
        except IntegrityError:
            db.rollback()
    finally:
        db.close()
    # action answers carry the fields too
    assert admin_post(hid, "take").json()["gone_reports"] == 2


def test_a_new_gone_flag_shows_up_in_an_admin_poll_with_since():
    _clean_slate_hazards()
    hid = make_hazard()
    first = staff_list()
    since = first["server_time"]
    assert [i["id"] for i in staff_list(since=since)["items"]] == []  # nothing changed yet
    before = _db_row(hid).updated_at
    assert gone(new_phone(), hid).status_code == 200
    assert _db_row(hid).updated_at == before  # the sender's own report is not touched by a flag
    got = staff_list(since=since)["items"]
    assert [(i["id"], i["gone_reports"]) for i in got] == [(hid, 1)]


def test_help_requests_have_no_gone_reports_and_a_closed_hazard_flags_no_longer_matter():
    _clean_slate_hazards()
    help_id = send(new_phone(), "help").json()["id"]
    assert admin_line(help_id)["gone_reports"] == 0 and admin_line(help_id)["may_be_gone"] is False
    hid = make_hazard()
    gone(new_phone(), hid)
    gone(new_phone(), hid)
    assert admin_line(hid)["may_be_gone"] is True
    assert admin_post(hid, "resolve", what_was_done="Cleared").status_code == 200
    closed = admin_line(hid, status="resolved")
    assert closed["gone_reports"] == 0 and closed["may_be_gone"] is False
    assert gone(new_phone(), hid).status_code == 404  # closed: nothing more to flag


def test_gone_gives_the_same_404_for_anything_that_cannot_be_flagged():
    _clean_slate_hazards()
    help_id = send(new_phone(), "help", where=HOME).json()["id"]
    pending = make_hazard((13.7620, 121.0583), phones=1)
    resolved = make_hazard((13.7500, 121.0583))
    assert admin_post(resolved, "resolve", what_was_done="Cleared").status_code == 200
    cancelled_phones = [new_phone() for _ in range(3)]
    ids = [send(p, "hazard", where=(13.7540, 121.0540)).json()["id"] for p in cancelled_phones]
    for p, rid in zip(cancelled_phones, ids):
        assert cancel(p, rid).status_code == 200
    marked_false = make_hazard((13.7580, 121.0600))
    assert admin_post(marked_false, "mark-false", reason="Not real").status_code == 200
    answers = [gone(new_phone(), i, where=(13.7560, 121.0580)) for i in (help_id, pending, resolved, ids[0], marked_false, 99999999)]
    assert {r.status_code for r in answers} == {404}, [r.status_code for r in answers]
    assert len({json.dumps(r.json()) for r in answers}) == 1
    for i in (help_id, pending, resolved, ids[0], marked_false):
        assert flag_rows(i) == 0


def test_gone_checks_its_body_and_needs_a_phone_id():
    _clean_slate_hazards()
    hid = make_hazard()
    p = new_phone()
    assert client.post(f"/api/hazards/{hid}/gone", json={"latitude": HOME[0], "longitude": HOME[1]}).status_code == 400
    assert client.post(f"/api/hazards/{hid}/gone", headers={"X-Phone-Id": "short"}, json={"latitude": HOME[0], "longitude": HOME[1]}).status_code == 400
    for body in ({}, {"latitude": HOME[0]}, {"latitude": 91, "longitude": 121.0}, {"latitude": 13.7, "longitude": 181},
                 {"latitude": "x", "longitude": 121.0}, {"latitude": HOME[0], "longitude": HOME[1], "note": "hi"}):
        assert client.post(f"/api/hazards/{hid}/gone", headers={"X-Phone-Id": p}, json=body).status_code == 422, body
    assert flag_rows(hid) == 0


def test_the_gone_answer_says_nothing_about_counts():
    _clean_slate_hazards()
    hid = make_hazard()
    answers = [gone(new_phone(), hid) for _ in range(3)]
    for r in answers:
        assert r.status_code == 200 and r.json() == {"ok": True}
        assert not any(ch.isdigit() for ch in r.text)  # no count, no id, no position
    # the public routes do not say it either
    assert all("gone" not in json.dumps(h) for h in nearby(HOME))


def test_the_purge_removes_the_gone_flags_of_deleted_hazards_and_keeps_the_others():
    _clean_slate_hazards()
    old_hid = make_hazard((13.7500, 121.0500))
    keep_hid = make_hazard((13.7640, 121.0600))
    for hid, where in ((old_hid, (13.7500, 121.0500)), (keep_hid, (13.7640, 121.0600))):
        gone(new_phone(), hid, where=where)
        gone(new_phone(), hid, where=where)
    assert flag_rows(old_hid) == 2 and flag_rows(keep_hid) == 2
    db = db_session()
    try:
        old_rows = [r.id for r in db.query(Report).filter(Report.group_id == old_hid).all()]
    finally:
        db.close()
    for rid in old_rows:
        set_created_at(rid, config.REPORTS_KEEP_DAYS + 1)
    db = db_session()
    try:
        assert report_service.purge_old_reports(db) >= len(old_rows)
    finally:
        db.close()
    assert flag_rows(old_hid) == 0 and flag_rows(keep_hid) == 2


def test_gone_has_the_same_read_limit_as_the_other_public_routes():
    _clean_slate_hazards()
    hid = make_hazard()
    old = config.REPORT_READ_MAX
    config.REPORT_READ_MAX = 3
    read_limiter.reset()
    try:
        p = new_phone()
        codes = [gone(p, hid).status_code for _ in range(4)]
        assert codes == [200, 200, 200, 429], codes
        assert gone(p, hid).headers.get("retry-after")
    finally:
        config.REPORT_READ_MAX = old
        read_limiter.reset()


def test_gone_does_not_touch_strikes_blocks_or_the_near_me_range():
    _clean_slate_hazards()
    hid = make_hazard()
    db = db_session()
    try:
        blocked_before = db.query(BlockedPhone).count()
    finally:
        db.close()
    for _ in range(5):
        gone(new_phone(), hid)
    db = db_session()
    try:
        assert db.query(BlockedPhone).count() == blocked_before
    finally:
        db.close()
    assert config.NEAR_ME_KM == 1


def test_an_older_database_without_the_flags_table_still_starts():
    """A database made before "It is gone" (no hazard_gone_flags table) gets the table on start and keeps its reports."""
    import sqlite3
    import subprocess
    old_db = Path(_tmp) / "old-before-gone.db"
    con = sqlite3.connect(old_db)
    con.executescript("""
        CREATE TABLE reports (
            id INTEGER PRIMARY KEY, kind VARCHAR NOT NULL, status VARCHAR NOT NULL, phone_hash VARCHAR NOT NULL,
            ip_hash VARCHAR NOT NULL, latitude FLOAT NOT NULL, longitude FLOAT NOT NULL, contact VARCHAR,
            note VARCHAR(140), category VARCHAR(40), people INTEGER, can_move VARCHAR, group_id INTEGER,
            created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, taken_by VARCHAR, taken_at DATETIME,
            closed_by VARCHAR, closed_at DATETIME, resolution_note TEXT, false_reason TEXT, verified_by VARCHAR, verified_at DATETIME);
        INSERT INTO reports (kind, status, phone_hash, ip_hash, latitude, longitude, category, group_id, created_at, updated_at)
            VALUES ('hazard', 'new', 'oldphone', 'x', 13.75, 121.05, 'Flooded road', 1, datetime('now'), datetime('now'));
    """)
    con.commit()
    con.close()
    code = (
        "import sys; sys.path.insert(0, %r)\n"
        "from app.main import app\n"
        "from app.database import SessionLocal\n"
        "from app.models import Report, HazardGoneFlag\n"
        "db = SessionLocal(); print(db.query(Report).count(), db.query(HazardGoneFlag).count())\n"
    ) % str(Path(__file__).resolve().parent.parent)
    env = dict(os.environ, DATABASE_URL=f"sqlite:///{old_db}")
    for _ in range(2):  # a second start changes nothing
        out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env)
        assert out.returncode == 0, out.stderr
        assert "1 0" in out.stdout
    cols = {row[1] for row in sqlite3.connect(old_db).execute("PRAGMA table_info(hazard_gone_flags)")}
    assert cols == {"id", "group_id", "phone_hash", "created_at"}


# --------------------------------------------------------------------------- Admin actions

def test_take_resolve_and_the_sender_sees_the_status_change():
    phone = new_phone()
    rid = send(phone, "help", contact="0917 222 3333").json()["id"]
    assert mine(phone)[0]["label"] == "New"

    r = client.post(f"/api/admin/reports/{rid}/take", headers=H_ADMIN_B)
    assert r.status_code == 200 and r.json()["status"] == "being_handled" and r.json()["taken_by"] == "Rey Admin"
    assert mine(phone)[0]["status"] == "being_handled" and mine(phone)[0]["label"] == "Being handled"
    # Taking it twice is fine for the same person; another Admin takes it over (see test_console.py).
    assert client.post(f"/api/admin/reports/{rid}/take", headers=H_ADMIN_B).status_code == 200
    other = client.post(f"/api/admin/reports/{rid}/take", headers=H_ADMIN_C)
    assert other.status_code == 200 and other.json()["taken_by"] != "Rey Admin"
    assert client.post(f"/api/admin/reports/{rid}/take", headers=H_ADMIN_B).json()["taken_by"] == "Rey Admin"  # and back

    # Resolve needs what was done.
    assert client.post(f"/api/admin/reports/{rid}/resolve", headers=H_ADMIN_B, json={}).status_code == 422
    assert client.post(f"/api/admin/reports/{rid}/resolve", headers=H_ADMIN_B, json={"what_was_done": "  "}).status_code == 422
    assert mine(phone)[0]["status"] == "being_handled"
    r = client.post(f"/api/admin/reports/{rid}/resolve", headers=H_ADMIN_B, json={"what_was_done": "Rescue team reached the family"})
    assert r.status_code == 200 and r.json()["status"] == "resolved"
    assert r.json()["resolution_note"] == "Rescue team reached the family"
    assert mine(phone)[0]["status"] == "resolved" and mine(phone)[0]["label"] == "Resolved"
    assert "Rescue team" not in json.dumps(mine(phone))  # the sender never sees the note
    # Closed reports cannot be changed again.
    assert client.post(f"/api/admin/reports/{rid}/resolve", headers=H_ADMIN_B, json={"what_was_done": "again"}).status_code == 409
    assert client.post(f"/api/admin/reports/{rid}/take", headers=H_ADMIN_B).status_code == 409
    assert client.post("/api/admin/reports/999999/take", headers=H_ADMIN_B).status_code == 404

    names = [a for a in audit_actions() if a[2] == f"report:{rid}"]
    assert ("Rey Admin", "report.take", f"report:{rid}") in names
    assert ("Rey Admin", "report.resolve", f"report:{rid}") in names


def test_mark_false_needs_a_reason_and_the_sender_sees_resolved():
    phone = new_phone()
    rid = send(phone, "help").json()["id"]
    assert client.post(f"/api/admin/reports/{rid}/mark-false", headers=H_ADMIN_B, json={}).status_code == 422
    assert client.post(f"/api/admin/reports/{rid}/mark-false", headers=H_ADMIN_B, json={"reason": ""}).status_code == 422
    r = client.post(f"/api/admin/reports/{rid}/mark-false", headers=H_ADMIN_B, json={"reason": "Called the number, no emergency"})
    assert r.status_code == 200 and r.json()["status"] == "false" and r.json()["false_reason"] == "Called the number, no emergency"
    assert mine(phone)[0]["status"] == "resolved"  # the sender gets one of the three words, never the reason
    assert "no emergency" not in json.dumps(mine(phone))
    assert ("Rey Admin", "report.mark_false", f"report:{rid}") in audit_actions()


def test_false_reports_block_a_phone_after_three():
    bad, good = new_phone(), new_phone()
    ids = []
    for _ in range(3):
        r = send(bad, "help")
        assert r.status_code == 201, r.text
        ids.append(r.json()["id"])
    # One and two false reports: still allowed to send.
    for rid in ids[:2]:
        assert client.post(f"/api/admin/reports/{rid}/mark-false", headers=H_ADMIN_B, json={"reason": "prank call"}).status_code == 200
    assert send(bad, "help").status_code == 201  # a 4th report is still allowed (only 2 are false)
    assert not _blocked(bad)
    # The third false report blocks the phone.
    assert client.post(f"/api/admin/reports/{ids[2]}/mark-false", headers=H_ADMIN_B, json={"reason": "prank call again"}).status_code == 200
    assert _blocked(bad)
    for kind in ("help", "hazard"):
        r = send(bad, kind)
        assert r.status_code == 403 and "911" in r.json()["detail"]
    # The blocked phone can still read its own reports; another phone is not affected.
    assert len(mine(bad)) == 4
    assert send(good, "help").status_code == 201
    db = db_session()
    try:
        block = db.query(BlockedPhone).filter(BlockedPhone.phone_hash == report_service.hash_phone_id(bad)).one()
        audit_rows = db.query(AuditLog).all()
        blocked_entries = [a for a in audit_rows if a.actor_name == "Rey Admin" and a.action == "report.phone_blocked"]
        assert any(a.target == f"blocked_phone:{block.id}" for a in blocked_entries)
        fragment = report_service.hash_phone_id(bad)[:8]
        assert not any(fragment in (a.target or "") or fragment in (a.detail or "") for a in audit_rows)
        # The audit log never holds the phone ID itself.
        assert not any(bad in (a.detail or "") or bad in (a.target or "") for a in audit_rows)
    finally:
        db.close()


def test_three_false_reports_from_different_phones_do_not_block_anyone():
    phones = [new_phone() for _ in range(3)]
    for p in phones:
        rid = send(p, "help").json()["id"]
        client.post(f"/api/admin/reports/{rid}/mark-false", headers=H_ADMIN_B, json={"reason": "not real"})
    assert not any(_blocked(p) for p in phones)
    assert all(send(p, "help").status_code == 201 for p in phones)


def _blocked(phone):
    db = db_session()
    try:
        return report_service.is_blocked(db, report_service.hash_phone_id(phone))
    finally:
        db.close()


def test_marking_a_hazard_false_counts_once_for_each_phone_in_it():
    _clean_slate_hazards()
    phones = [new_phone() for _ in range(3)]
    for p in phones:
        send(p, "hazard")
    item = staff_list(kind="hazard")["items"][0]
    assert item["report_count"] == 3
    r = client.post(f"/api/admin/reports/{item['id']}/mark-false", headers=H_ADMIN_B, json={"reason": "Nothing there"})
    assert r.status_code == 200 and r.json()["status"] == "false"
    assert nearby(HOME) == []
    db = db_session()
    try:
        for p in phones:
            assert db.query(Report).filter(Report.phone_hash == report_service.hash_phone_id(p), Report.status == "false").count() == 1
    finally:
        db.close()


# --------------------------------------------------------------------------- Admin list

def test_admin_list_flags_new_help_requests():
    # Close whatever earlier checks left open, so the counts below are exact.
    for item in staff_list()["items"]:
        client.post(f"/api/admin/reports/{item['id']}/resolve", headers=H_ADMIN_B, json={"what_was_done": "test clean-up"})
    empty = staff_list()
    assert empty["has_new_help"] is False and empty["new_help_count"] == 0 and empty["items"] == []
    assert empty["refresh_seconds"] == config.RESPONDER_REFRESH_SECONDS == 10

    h1 = send(new_phone(), "help", where=HOME).json()["id"]
    hz = send(new_phone(), "hazard", where=FAR).json()["id"]
    h2 = send(new_phone(), "help", where=NEAR).json()["id"]
    data = staff_list()
    assert data["has_new_help"] is True and data["new_help_count"] == 2
    assert data["latest_report_id"] == h2
    # Help requests nobody has taken come first, longest waiting first; then the hazard.
    assert [i["id"] for i in data["items"]] == [h1, h2, hz]
    assert [i["is_new_help"] for i in data["items"]] == [True, True, False]

    client.post(f"/api/admin/reports/{h1}/take", headers=H_ADMIN_B)
    data = staff_list()
    assert data["new_help_count"] == 1 and data["has_new_help"] is True
    assert next(i for i in data["items"] if i["id"] == h1)["is_new_help"] is False
    client.post(f"/api/admin/reports/{h2}/take", headers=H_ADMIN_B)
    assert staff_list()["has_new_help"] is False  # the red alert goes away
    # Filters; closed reports only when asked for.
    assert [i["kind"] for i in staff_list(kind="hazard")["items"]] == ["hazard"]
    client.post(f"/api/admin/reports/{h1}/resolve", headers=H_ADMIN_B, json={"what_was_done": "Done"})
    assert h1 not in [i["id"] for i in staff_list()["items"]]
    assert h1 in [i["id"] for i in staff_list(include_closed=True)["items"]]


# --------------------------------------------------------------------------- roles

def test_the_report_routes_need_an_admin():
    rid = send(new_phone(), "help").json()["id"]
    routes = [
        ("get", "/api/admin/reports", None),
        ("post", f"/api/admin/reports/{rid}/take", None),
        ("post", f"/api/admin/reports/{rid}/resolve", {"what_was_done": "x done"}),
        ("post", f"/api/admin/reports/{rid}/mark-false", {"reason": "x reason"}),
        ("post", f"/api/admin/reports/{rid}/verify", None),
    ]
    for method, path, body in routes:
        # No token, a made-up token: 401.
        assert getattr(client, method)(path, **({"json": body} if body else {})).status_code == 401, path
        bad = getattr(client, method)(path, headers={"Authorization": "Bearer nope"}, **({"json": body} if body else {}))
        assert bad.status_code == 401, path
    # Nothing changed.
    db = db_session()
    try:
        assert db.get(Report, rid).status == "new"
    finally:
        db.close()
    # The public phone ID is not a staff sign-in.
    assert client.get("/api/admin/reports", headers={"X-Phone-Id": new_phone()}).status_code == 401
    # Any Admin gets through.
    assert client.get("/api/admin/reports", headers=H_ADMIN_B).status_code == 200
    assert client.get("/api/admin/reports", headers=H_ADMIN).status_code == 200
    assert client.post(f"/api/admin/reports/{rid}/take", headers=H_ADMIN).status_code == 200
    # A locked-out (signed out) token stops working.
    token = auth("Ria Admin")
    client.post("/api/auth/sign-out", headers=token)
    assert client.get("/api/admin/reports", headers=token).status_code == 401


# --------------------------------------------------------------------------- limits

def test_report_limits_per_phone_ip_and_cooldown():
    old = (config.REPORT_PHONE_COOLDOWN_SECONDS, config.REPORT_PHONE_MAX, config.REPORT_IP_MAX)
    try:
        # Cooldown: one report of each kind per phone.
        report_limiter.reset()
        config.REPORT_PHONE_COOLDOWN_SECONDS = 60
        p = new_phone()
        assert send(p, "help").status_code == 201
        r = send(p, "help")
        assert r.status_code == 429 and "Retry-After" in r.headers
        assert send(p, "hazard", where=FAR).status_code == 201  # the other kind has its own cooldown

        # Per phone.
        report_limiter.reset()
        config.REPORT_PHONE_COOLDOWN_SECONDS, config.REPORT_PHONE_MAX = 0, 2
        p = new_phone()
        assert [send(p, "help").status_code for _ in range(3)] == [201, 201, 429]
        assert send(new_phone(), "help").status_code == 201  # another phone is fine

        # Per IP (all test calls come from one IP).
        report_limiter.reset()
        config.REPORT_PHONE_MAX, config.REPORT_IP_MAX = 1000, 3
        assert [send(new_phone(), "help").status_code for _ in range(4)] == [201, 201, 201, 429]
    finally:
        config.REPORT_PHONE_COOLDOWN_SECONDS, config.REPORT_PHONE_MAX, config.REPORT_IP_MAX = old
        report_limiter.reset()


def test_a_refused_report_does_not_use_up_the_allowance():
    old = config.REPORT_PHONE_MAX
    config.REPORT_PHONE_MAX = 1
    report_limiter.reset()
    try:
        p = new_phone()
        assert send(p, "help", note="x" * 500).status_code == 422  # invalid: refused before the limit
        assert send(p, "help").status_code == 201
    finally:
        config.REPORT_PHONE_MAX = old
        report_limiter.reset()


def test_read_limits():
    old = config.REPORT_READ_MAX
    config.REPORT_READ_MAX = 3
    read_limiter.reset()
    try:
        p = new_phone()
        codes = [client.get("/api/reports/mine", headers={"X-Phone-Id": p}).status_code for _ in range(4)]
        assert codes == [200, 200, 200, 429], codes
    finally:
        config.REPORT_READ_MAX = old
        read_limiter.reset()


def test_nearby_checks_its_numbers():
    assert client.get("/api/hazards/nearby").status_code == 422
    assert client.get("/api/hazards/nearby", params={"latitude": 95, "longitude": 121}).status_code == 422
    assert client.get("/api/hazards/nearby", params={"latitude": "nan", "longitude": 121}).status_code == 422


# --------------------------------------------------------------------------- purge

def test_purge_deletes_reports_after_the_retention_time():
    db = db_session()
    try:
        blocked_before = db.query(BlockedPhone).count()
    finally:
        db.close()
    phone = new_phone()
    old_id = send(phone, "help", contact="0917 OLD OLD").json()["id"]
    edge_id = send(phone, "help").json()["id"]
    fresh_id = send(phone, "help").json()["id"]
    set_created_at(old_id, config.REPORTS_KEEP_DAYS + 1)
    set_created_at(edge_id, config.REPORTS_KEEP_DAYS - 1)

    db = db_session()
    try:
        deleted = report_service.purge_old_reports(db)
        assert deleted >= 1
        assert db.get(Report, old_id) is None
        assert db.get(Report, edge_id) is not None and db.get(Report, fresh_id) is not None
        assert db.query(BlockedPhone).count() == blocked_before  # blocks are kept
        # Running it again deletes nothing and is harmless.
        assert report_service.purge_old_reports(db) == 0
    finally:
        db.close()
    assert old_id not in [m["id"] for m in mine(phone)]
    assert ("(system)", "report.purge", None) in audit_actions()

    # The days are a setting, and the same function can be run with a later "now".
    db = db_session()
    try:
        later = report_service._now() + timedelta(days=config.REPORTS_KEEP_DAYS + 1)
        assert report_service.purge_old_reports(db, now=later) >= 2  # edge and fresh are old by then
        assert db.get(Report, edge_id) is None and db.get(Report, fresh_id) is None
    finally:
        db.close()


def test_purge_also_works_for_hazard_groups_and_blocks_survive():
    _clean_slate_hazards()
    phones = [new_phone() for _ in range(3)]
    ids = [send(p, "hazard").json()["id"] for p in phones]
    # The first report is old, the others are newer: the hazard still works with its first report gone.
    set_created_at(ids[0], config.REPORTS_KEEP_DAYS + 5)
    db = db_session()
    try:
        assert report_service.purge_old_reports(db) >= 1
    finally:
        db.close()
    item = staff_list(kind="hazard")["items"][0]
    assert item["report_count"] == 2 and item["phones"] == 2
    assert client.post(f"/api/admin/reports/{item['id']}/take", headers=H_ADMIN_B).status_code == 200

    # A blocked phone stays blocked after its reports are purged.
    bad = new_phone()
    for _ in range(3):
        rid = send(bad, "help").json()["id"]
        client.post(f"/api/admin/reports/{rid}/mark-false", headers=H_ADMIN_B, json={"reason": "prank"})
    assert _blocked(bad)
    db = db_session()
    try:
        report_service.purge_old_reports(db, now=report_service._now() + timedelta(days=config.REPORTS_KEEP_DAYS + 1))
    finally:
        db.close()
    assert mine(bad) == [] and _blocked(bad) and send(bad, "help").status_code == 403


def test_purge_script_runs():
    import subprocess
    script = Path(__file__).resolve().parent.parent / "scripts" / "purge_reports.py"
    env = dict(os.environ)
    out = subprocess.run([sys.executable, str(script)], capture_output=True, text=True, env=env, cwd=script.parent.parent)
    assert out.returncode == 0, out.stderr
    assert "Deleted" in out.stdout and "report(s)" in out.stdout


# --------------------------------------------------------------------------- part 2b: category, people, can_move

def test_category_is_required_and_limited():
    phone = new_phone()
    body = {"kind": "hazard", "latitude": HOME[0], "longitude": HOME[1]}
    post = lambda b: client.post("/api/reports", headers={"X-Phone-Id": phone}, json=b)  # noqa: E731
    assert post(body).status_code == 422  # missing
    for bad in ("", "   ", "x" * (config.REPORT_CATEGORY_MAX + 1)):
        assert post({**body, "category": bad}).status_code == 422, repr(bad)
    ok = post({**body, "category": "  Fallen   tree or pole "})
    assert ok.status_code == 201, ok.text
    assert mine(phone)[0]["category"] == "Fallen tree or pole"  # trimmed, single spaces
    assert post({**body, "category": "x" * config.REPORT_CATEGORY_MAX}).status_code in (200, 201)  # 40 is allowed


def test_contact_is_required_for_help_and_optional_for_hazards():
    phone = new_phone()
    base = {"kind": "help", "category": "Trapped", "latitude": HOME[0], "longitude": HOME[1]}
    for extra in ({}, {"contact": ""}, {"contact": "   "}, {"contact": None}):
        r = client.post("/api/reports", headers={"X-Phone-Id": phone}, json={**base, **extra})
        assert r.status_code == 422 and "contact" in json.dumps(r.json()).lower(), (extra, r.text)
    assert mine(phone) == []
    assert send(phone, "help", contact="0917 123 4567").status_code == 201
    haz = {"kind": "hazard", "category": "Landslide", "latitude": FAR[0], "longitude": FAR[1]}
    assert client.post("/api/reports", headers={"X-Phone-Id": new_phone()}, json=haz).status_code == 201  # no contact: fine
    assert send(new_phone(), "hazard", where=FAR, contact="0917 555 6666").status_code in (200, 201)


def test_people_and_can_move_are_for_help_requests_only():
    phone = new_phone()
    # Allowed on a help request, and both are optional.
    assert send(phone, "help", people=1, can_move="yes").status_code == 201
    assert send(phone, "help", people=999, can_move="no").status_code == 201
    assert send(phone, "help", can_move="unsure").status_code == 201
    assert send(phone, "help").status_code == 201
    # Wrong values.
    for extra in ({"people": 0}, {"people": 1000}, {"people": -3}, {"people": 2.5}, {"people": "3"},
                  {"people": True}, {"can_move": "maybe"}, {"can_move": ""}, {"can_move": "Yes"}):
        r = send(phone, "help", **extra)
        assert r.status_code == 422, f"{extra} gave {r.status_code}"
    # Refused on a hazard, with a message that says why.
    for extra, word in (({"people": 2}, "people"), ({"can_move": "yes"}, "can_move")):
        r = send(phone, "hazard", **extra)
        assert r.status_code == 422, extra
        assert word in json.dumps(r.json()) and "help request" in json.dumps(r.json())
    # Anything else is still refused.
    assert send(phone, "help", injured=2).status_code == 422
    assert send(phone, "help", name="Juan").status_code == 422


def test_admins_see_category_people_and_can_move_the_public_does_not():
    _clean_slate_hazards()
    phone, other = new_phone(), new_phone()
    r = send(phone, "help", category="Need rescue", people=4, can_move="unsure", contact="0917 PRIVATE 1")
    assert r.status_code == 201
    rid = r.json()["id"]
    item = next(i for i in staff_list()["items"] if i["id"] == rid)
    assert (item["category"], item["people"], item["can_move"]) == ("Need rescue", 4, "unsure")
    assert item["categories"] == ["Need rescue"]
    # The action responses carry the same fields.
    taken = client.post(f"/api/admin/reports/{rid}/take", headers=H_ADMIN_B).json()
    assert (taken["category"], taken["people"], taken["can_move"]) == ("Need rescue", 4, "unsure")
    # The sender sees their own category, but not the head count or can_move or the contact.
    mine_now = next(m for m in mine(phone) if m["id"] == rid)
    assert mine_now["category"] == "Need rescue"
    assert not ({"people", "can_move", "contact"} & set(mine_now))
    # The public sees none of it.
    assert mine(other) == [] and nearby(HOME) == []
    for text in (client.get("/api/facilities").text, json.dumps(nearby(HOME, other))):
        assert "Need rescue" not in text and "PRIVATE" not in text
    # A hazard item has no people / can_move.
    hz = send(new_phone(), "hazard", where=FAR, category="Landslide").json()["id"]
    hz_item = next(i for i in staff_list(kind="hazard")["items"] if i["id"] == hz)
    assert hz_item["category"] == "Landslide" and hz_item["people"] is None and hz_item["can_move"] is None
    # Close what this check opened.
    client.post(f"/api/admin/reports/{rid}/resolve", headers=H_ADMIN_B, json={"what_was_done": "test clean-up"})
    client.post(f"/api/admin/reports/{hz}/resolve", headers=H_ADMIN_B, json={"what_was_done": "test clean-up"})


def test_hazards_group_whatever_the_category():
    _clean_slate_hazards()
    cats = ["Flooded road", "Blocked road", "Other"]
    phones = [new_phone() for _ in cats]
    for i, (p, c) in enumerate(zip(phones, cats)):
        assert send(p, "hazard", where=(HOME[0] + 0.0002 * i, HOME[1]), category=c).status_code == 201  # all within ~45 m
    items = staff_list(kind="hazard")["items"]
    assert len(items) == 1 and items[0]["report_count"] == 3 and items[0]["phones"] == 3
    assert items[0]["category"] == "Flooded road"  # the first report's
    assert items[0]["categories"] == cats
    spots = nearby(HOME)
    assert len(spots) == 1 and spots[0]["status"] == "unconfirmed" and spots[0]["category"] == "Flooded road"
    assert set(spots[0]) == {"id", "latitude", "longitude", "status", "label", "category", "report_count", "last_reported_at"}
    # The same phone sending a different category for the same place still counts once.
    again = send(phones[0], "hazard", category="Landslide")
    assert again.status_code == 200
    assert staff_list(kind="hazard")["items"][0]["report_count"] == 3


def test_an_older_database_gets_the_new_columns_and_keeps_its_reports():
    """A reports table made by part 2 (no category / people / can_move) is upgraded on start."""
    import sqlite3
    import subprocess
    old_db = Path(_tmp) / "old-part2.db"
    con = sqlite3.connect(old_db)
    con.executescript("""
        CREATE TABLE reports (
            id INTEGER PRIMARY KEY, kind VARCHAR NOT NULL, status VARCHAR NOT NULL, phone_hash VARCHAR NOT NULL,
            ip_hash VARCHAR NOT NULL, latitude FLOAT NOT NULL, longitude FLOAT NOT NULL, contact VARCHAR,
            note VARCHAR(140), group_id INTEGER, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL,
            taken_by VARCHAR, taken_at DATETIME, closed_by VARCHAR, closed_at DATETIME,
            resolution_note TEXT, false_reason TEXT, verified_by VARCHAR, verified_at DATETIME);
        INSERT INTO reports (kind, status, phone_hash, ip_hash, latitude, longitude, contact, note, created_at, updated_at)
            VALUES ('help', 'new', 'oldphone', 'x', 13.75, 121.05, '0917 OLD', 'from part 2', datetime('now'), datetime('now'));
    """)
    con.commit()
    con.close()
    code = (
        "import sys; sys.path.insert(0, %r)\n"
        "from app.main import app\n"
        "from app.database import SessionLocal\n"
        "from app.models import Report\n"
        "db = SessionLocal(); r = db.query(Report).one()\n"
        "print(r.note, r.category, r.people, r.can_move)\n"
        "from app import report_service, database\n"
        "print('again', report_service.upgrade_report_columns(database.engine))\n"
    ) % str(Path(__file__).resolve().parent.parent)
    env = dict(os.environ, DATABASE_URL=f"sqlite:///{old_db}")
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env)
    assert out.returncode == 0, out.stderr
    assert "from part 2 None None None" in out.stdout  # old row kept, new columns empty
    assert "again []" in out.stdout  # a second start adds nothing
    cols = {row[1] for row in sqlite3.connect(old_db).execute("PRAGMA table_info(reports)")}
    assert {"category", "people", "can_move"} <= cols


def test_existing_endpoints_still_work():
    assert client.get("/api/health").status_code == 200
    assert len(client.get("/api/facilities").json()) > 0


def run_all() -> int:
    tests = [(n, f) for n, f in sorted(globals().items(), key=lambda kv: list(globals()).index(kv[0])) if n.startswith("test_") and callable(f)]
    failed = 0
    for name, fn in tests:
        try:
            fn()
            print(f"PASS  {name}")
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"FAIL  {name}: {type(e).__name__}: {e}")
    print(f"\n{len(tests) - failed} of {len(tests)} checks passed.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(run_all())
