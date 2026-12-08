from typing import Literal

Purpose = Literal["plain", "query", "document", "similarity"]

PROMPTS: dict[Purpose, str] = {
    "plain": "",
    "query": "task: search result | query:",
    "document": "title: none | text:",
    "similarity": "task: sentence similarity | query:",
}
