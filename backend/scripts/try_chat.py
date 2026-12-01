"""
Ask Silo one question from the command line, using the REAL provider from backend/.env.

    cd backend
    py scripts/try_chat.py "What should I put in a go-bag?"

Prints the answer and the topic from `chat_service.answer`. With CHAT_PROVIDER=placeholder (the
default) or no GEMINI_API_KEY it prints the placeholder answer. With CHAT_PROVIDER=gemini and a key
it makes ONE real Gemini call. It never prints the key.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import chat_service, config  # noqa: E402  (importing config also reads backend/.env)


def main(argv) -> int:
    question = " ".join(argv).strip()
    if not question:
        print('Usage: py scripts/try_chat.py "your question"')
        return 2
    print(f"Provider: {config.CHAT_PROVIDER}   Key set: {'yes' if config.GEMINI_API_KEY else 'no'}")
    result = chat_service.answer(question)
    print(f"Topic:  {result.topic}")
    print(f"Answer: {result.answer}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
