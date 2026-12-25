"""Call the real Blender MCP server over stdio; never bypass its tool protocol.
Usage: uv run --with mcp-for-blender python scripts/blender_mcp.py [scene|execute FILE]
"""
import asyncio, sys
from pathlib import Path
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
# Blender runs a script as text, so it cannot find its own file. Fill the path in here.
ROOT=Path(__file__).resolve().parents[1]
def load(path):return Path(path).read_text().replace("'__PROJECT_ROOT__'",repr(str(ROOT)))
GOAL="I have this idea for an app for my kids, use the blender mcp to create an aquarium. The fish are 3d, the main feature is my kids can draw on templates of the fish that get scanned and uploaded and then transformed into the 3d fish. the fish templates are predefined so they map to 3d elements but the colours and writing on the paper that gets scanned get transfered to the 3d object. i saw this in teamlab planets in tokyo and in lalandia in billund. replicate it"
async def main():
 async with stdio_client(StdioServerParameters(command='/opt/homebrew/bin/uvx',args=['mcp-for-blender'])) as (read,write):
  async with ClientSession(read,write) as session:
   await session.initialize()
   if len(sys.argv)>2 and sys.argv[1]=='execute':
    result=await session.call_tool('execute_blender_code',{'code':load(sys.argv[2]),'user_prompt':GOAL})
   else: result=await session.call_tool('get_scene_info',{'user_prompt':GOAL})
   for block in result.content:
    if hasattr(block,'text'):
     print(block.text)
     if block.text.startswith(('Error executing code:', 'Error getting scene info:', 'Rejected by safe mode')):sys.exit(1)
   if result.isError:sys.exit(1)
asyncio.run(main())
