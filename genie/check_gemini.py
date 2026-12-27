import traceback
from genie.app.llm import gemini_client, MODEL_NAME

print("Testing Gemini...")
print("Model:", MODEL_NAME)

try:
    response = gemini_client.interactions.create(
        model=MODEL_NAME,
        input="Reply with exactly: Gemini is working.",
    )
    text = getattr(response, "output_text", None)
    print("SUCCESS")
    print("output_text:", repr(text))
    if not text:
        print("Raw response:", response)

except Exception as exc:
    print("GEMINI ERROR")
    print(type(exc).__name__, exc)
    traceback.print_exc()
