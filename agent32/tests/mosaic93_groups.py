"""Local public storage partitions. Uses only a synthetic color preference."""

import asyncio
from contextlib import AsyncExitStack

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import Command
from browser import DEMO, Browser


async def test():
    engine = Browser(None)
    try:
        async with AsyncExitStack() as stack:

            async def new(name):
                tab = await stack.enter_async_context(
                    engine.page(
                        Command(mode="browser", urls=[DEMO], container=name), {}
                    )
                )
                await tab.goto(DEMO)
                return tab

            work = await new("work")
            await work.p.evaluate("localStorage.setItem('color','blue')")
            other = await new("work")
            assert await other.p.evaluate("localStorage.getItem('color')") == "blue"
            home = await new("personal")
            assert await home.p.evaluate("localStorage.getItem('color')") is None
            temp = await new("")
            await temp.p.evaluate("localStorage.setItem('color','green')")
            temp2 = await new("")
            assert await temp2.p.evaluate("localStorage.getItem('color')") is None
            await work.__aexit__()
            assert await other.p.evaluate("localStorage.getItem('color')") == "blue"
            await other.__aexit__()
            again = await new("work")
            assert await again.p.evaluate("localStorage.getItem('color')") is None
        assert not engine.public_pool.groups
        print(
            "Container sharing, isolation, temporary tabs and last-close cleanup passed"
        )
    finally:
        await engine.close()


if __name__ == "__main__":
    asyncio.run(test())
