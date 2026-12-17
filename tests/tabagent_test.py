"""Check that model output can select only an observed public reading control."""
import asyncio
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tabagent import Problem, plan


class Model:
    def __init__(self):
        self.reply = "1"

    async def ask(self, question, text, *args, baseline=False):
        assert baseline is True
        return self.reply


async def main():
    model = Model()
    controls = [
        dict(id="0",kind="click",label="Отправить",reading=False),
        dict(id="1",kind="click",label="Описание товара",reading=True,target="https://demo.mango.example/details"),
        dict(id="2",kind="fill",label="Имя",search=False,reading=False),
    ]
    async def ask(text, **args):
        return await plan(text,controls,"Описание и фотографии",model,**args)

    step = await ask("Узнай размеры товара")
    assert step["follow_up"] and step["confirm"] and step["action"]["id"] == "1"
    assert step["action"]["target"].endswith("/details")
    model.reply = "Нажми «Отправить»"
    assert await ask("Узнай размеры товара", read_only=True) == {"answer": model.reply}
    assert await ask("Узнай размеры товара") == {"answer": model.reply}
    model.reply = "0"
    for text in ["Нажми «Отправить»","Введи Иван", "Открой запрошенную форму","Найди 01234567"]:
        try:
            await ask(text)
        except Problem:
            continue
        raise AssertionError(text)
    assert (await ask("Открой описание товара"))["confirm"]
    print("Local planning, single follow-up, link approval, private fields and untrusted answers OK")


if __name__ == '__main__':
    asyncio.run(main())
