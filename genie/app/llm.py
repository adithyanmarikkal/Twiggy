
from google import genai

from genie.app.config import GEMINI_API_KEY, GEMINI_MODEL


# Shared Gemini client.
gemini_client = genai.Client(
    api_key=GEMINI_API_KEY
)

MODEL_NAME = GEMINI_MODEL
