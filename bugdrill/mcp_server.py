"""Lets an AI assistant run drills for you, through MCP."""

from mcp.server.mcpserver import MCPServer

from bugdrill import drill

server = MCPServer(
    "bugdrill",
    instructions="These tools run a debugging exercise. The person must find the bug themselves. "
    "Do not open the drill folder, compare it with the original, or tell them the fix.",
)


@server.tool()
def start_drill(project_folder: str) -> str:
    """Copy a project, plant one bug in the copy, and return the customer's complaint."""
    try:
        state = drill.start(project_folder)
    except drill.DrillError as problem:
        return str(problem)
    return f"Complaint: {state['complaint']}\nFolder to fix: {state['folder']}"


@server.tool()
def check_drill() -> str:
    """Run the tests on the person's fix and say whether the bug is gone."""
    try:
        state = drill.load()
    except drill.DrillError as problem:
        return str(problem)
    result = drill.check(state)
    if result["ok"]:
        return f"Fixed in {result['minutes']} minutes with {state['hints_used']} hints. {state['why']}"
    return f"Not fixed yet.\n{result['output'][-2000:]}"


@server.tool()
def get_hint() -> str:
    """Give the next hint. Only use this when the person asks for one."""
    try:
        return drill.next_hint(drill.load())
    except drill.DrillError as problem:
        return str(problem)


def main():
    server.run()


if __name__ == "__main__":
    main()
