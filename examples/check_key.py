"""Local demo. No network calls, no credential output."""

import os
import sys

if not os.environ.get("DEEPSEEK_API_KEY"):
    sys.exit("DEEPSEEK_API_KEY is missing.")
print("DEEPSEEK_API_KEY is available to this process.")
