"""Networkless native Nanobot AgentRunner protocol worker. No built-in tools or plugins.
The trusted host supplies every model request and executes only its isolated registered tools.
SPDX-License-Identifier: Apache-2.0
"""
import sys
# Keep third-party logs off the protocol stream.
_wire = sys.stdout
sys.stdout = sys.stderr
import asyncio
import importlib.metadata
import json
from nanobot.agent.runner import AgentRunner, AgentRunSpec
from nanobot.agent.tools.registry import ToolRegistry
from nanobot.agent.tools.base import Tool, ToolResult
from nanobot.providers.base import LLMProvider, LLMResponse, LLMUsage, ToolCallRequest, GenerationSettings
from nanobot.utils.llm_runtime import LLMRuntime

VERSION = "0.5.1"
MAX_LINE = 2_000_000
def send(obj):
    _wire.write(json.dumps(obj, ensure_ascii=False, default=str) + "\n")
    _wire.flush()
def receive():
    raw=sys.stdin.readline(MAX_LINE+1)
    if not raw or len(raw)>MAX_LINE: raise RuntimeError("Invalid RPC response")
    return json.loads(raw)
_seq=0
def rpc(kind, payload):
    global _seq
    _seq+=1
    send({"type":"request","id":_seq,"kind":kind,"payload":payload})
    response=receive()
    if response.get("id")!=_seq: raise RuntimeError("RPC response ID mismatch")
    if response.get("error"): raise RuntimeError("Trusted host rejected request")
    return response.get("result")

def messages_to_wire(messages):
    allow=("role","content","tool_calls","tool_call_id","name")
    return [{k:m[k] for k in allow if k in m} for m in messages if m.get("role") in ("system","user","assistant","tool")]

class ProxyProvider(LLMProvider):
    def __init__(self, model):
        super().__init__(api_key=None,api_base=None,provider_name="badgr-local")
        self.model=model
        self.supports_images=False
    def get_default_model(self): return self.model
    async def chat(self,messages,tools=None,model=None,max_tokens=1536,temperature=.2,reasoning_effort=None,tool_choice=None):
        data=rpc("model",{"messages":messages_to_wire(messages),"toolNames":[t.get("function",{}).get("name") for t in tools or []]})
        msg=data.get("message",{})
        calls=[ToolCallRequest(id=c["id"],name=c["function"]["name"],arguments=c["function"].get("arguments","{}")) for c in msg.get("tool_calls") or []]
        u=data.get("usage") or {}
        usage=LLMUsage(input_tokens=u["prompt_tokens"],output_tokens=u["completion_tokens"],total_tokens=u.get("total_tokens",u["prompt_tokens"]+u["completion_tokens"]),reported_tokens=u.get("total_tokens",u["prompt_tokens"]+u["completion_tokens"])) if isinstance(u.get("prompt_tokens"),int) and isinstance(u.get("completion_tokens"),int) else None
        return LLMResponse(content=msg.get("content"),tool_calls=calls,finish_reason=data.get("finishReason") or ("tool_calls" if calls else "stop"),usage=usage)
    async def chat_stream_with_retry(self,**kwargs):
        # No automatic provider retry: every real model request is metered by the host.
        return await self.chat(**{k:v for k,v in kwargs.items() if k in ("messages","tools","model","max_tokens","temperature","reasoning_effort","tool_choice")})
    async def chat_with_retry(self,**kwargs):
        return await self.chat(**{k:v for k,v in kwargs.items() if k in ("messages","tools","model","max_tokens","temperature","reasoning_effort","tool_choice")})

class ProxyTool(Tool):
    _plugin_discoverable=False
    def __init__(self, definition):
        self.definition=definition
    @property
    def name(self): return self.definition["name"]
    @property
    def description(self): return self.definition["description"]
    @property
    def parameters(self): return self.definition["parameters"]
    async def execute(self, **kwargs):
        result=rpc("tool",{"name":self.name,"args":kwargs})
        content=json.dumps(result,ensure_ascii=False)[:131072]
        return ToolResult(content,is_error=not result.get("ok",False))

async def no_summary(*args,**kwargs): return None
async def main(config):
    if importlib.metadata.version("nanobot-ai") != VERSION:
        raise RuntimeError("Nanobot version must be "+VERSION)
    if config.get("probe"):
        send({"type":"done","result":{"version":VERSION,"runner":AgentRunner.__name__}})
        return
    registry=ToolRegistry()
    for tool in config["tools"]:
        registry.register(ProxyTool(tool["function"]))
    budget=config["budget"]
    provider=ProxyProvider(config["model"])
    runtime=LLMRuntime(provider=provider,model=config["model"],generation=GenerationSettings(temperature=budget["temperature"],max_tokens=budget["maxTokens"],reasoning_effort=None),context_window_tokens=budget["context"])
    spec=AgentRunSpec(initial_messages=config["initialMessages"],tools=registry,runtime=runtime,max_iterations=budget["maxIterations"],max_tool_result_chars=131072,concurrent_tools=False,workspace=None,session_key=None,consolidate_history=no_summary,finalize_on_max_iterations=False)
    r=await AgentRunner().run(spec)
    send({"type":"done","result":{"content":r.final_content or "","stopReason":r.stop_reason,"error":r.error}})
try:
    asyncio.run(main(receive()))
except Exception as e:
    send({"type":"error","error":type(e).__name__+": "+str(e)[:1000]})
    sys.exit(1)
