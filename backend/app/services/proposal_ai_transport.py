"""Bounded OpenAI Responses transport. Never log keys, prompts, images or raw API errors."""

from openai import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AsyncOpenAI,
    AuthenticationError,
    RateLimitError,
)

from app.core.config import Settings


class ProposalAiError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.diagnostics = {"events": [], "usage": {}, "responseIds": []}


def create_proposal_ai_client(settings: Settings) -> AsyncOpenAI:
    key = settings.OPENAI_API_KEY.get_secret_value()
    if not key:
        raise ProposalAiError(
            "not_configured", "AI is not configured. You can continue editing manually."
        )
    return AsyncOpenAI(
        api_key=key,
        base_url="https://api.openai.com/v1",
        timeout=settings.OPENAI_PROPOSAL_TIMEOUT_SECONDS,
        max_retries=1,
    )


async def request_proposal_response(
    client, *, model: str, instructions: str, messages: list, tools: list
):
    try:
        response = await client.responses.create(
            model=model,
            instructions=instructions,
            input=messages,
            tools=tools,
            parallel_tool_calls=False,
            store=False,
            reasoning={"effort": "low"},
            max_output_tokens=6000,
        )
    except AuthenticationError:
        raise ProposalAiError(
            "authentication",
            "The AI connection needs a valid server API key. Manual editing is available.",
        ) from None
    except RateLimitError:
        raise ProposalAiError(
            "rate_limit", "AI is temporarily rate limited. Retry or continue manually."
        ) from None
    except (APITimeoutError, APIConnectionError):
        raise ProposalAiError(
            "connection", "AI could not finish the request. Your saved draft is unchanged."
        ) from None
    except APIStatusError:
        raise ProposalAiError(
            "api_error", "AI could not complete this request. Retry or continue manually."
        ) from None
    if response.status != "completed":
        raise ProposalAiError(
            "incomplete", "AI did not finish its response. Your saved draft is unchanged."
        )
    return response
