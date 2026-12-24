"""One proposal at a time for an existing, public Mango browser tab."""
import re
from pydantic import BaseModel, ConfigDict, Field
from net import Problem


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    task: str = Field(min_length=1, max_length=260)
    page: str = Field(min_length=1, max_length=4096)
    # Only human-entered steps are parsed. Model output can never become a command.
    read_only: bool = False


unsafe = re.compile(
    r"парол|секрет|токен|войти|вход в|авториз|регистрац|удал|отправ|подписа|"
    r"оплат|заказ|купить|плат[её]ж|скача|установи|опублику|загрузить файл|"
    r"password|token|secret|sign.?in|login|delete|subscribe|submit|send|post\b|"
    r"payment|checkout|purchase|download|upload|@|\d{6}", re.I
)
search_button = re.compile(r"(?:найти|искать|поиск|search|find|go)[.!]?", re.I)
expand = re.compile(r"(?:показать|ещё|еще|подробнее|раскрыть|show|more|read more|expand)\b", re.I)


def short(text):
    return text.strip(" \t«»\"“”").casefold().replace("ё", "е")


def proposal(c, value="", confirm=True):
    return dict(action=dict(op=c["kind"], id=c["id"], expected=c["label"],
                            value=value, target=c.get("target", "")), confirm=confirm)


async def plan(task, controls, text, ai, read_only=False):
    if unsafe.search(task):
        raise Problem("Только чтение и публичный поиск. Личные данные и операции с аккаунтом недоступны.")
    buttons = [c for c in controls if c["kind"] == "click" and not unsafe.search(c["label"])
               and (c["reading"] or search_button.fullmatch(c["label"]))]
    if not read_only:
        direction = {"вверх": "up", "вниз": "down", "прокрути вниз": "down",
                     "прокрути вверх": "up"}.get(short(task))
        if direction:
            return dict(action=dict(op=direction), confirm=False)
        fill = re.fullmatch(r"(?:введи|введите|напечатай|набери|найди|поищи|ищи|search)\s+(.+)", task, re.I)
        if fill and not re.match(r"(?:на странице|в тексте|на этой странице)\b", fill[1], re.I):
            fields = [c for c in controls if c["kind"] == "fill" and c.get("search")
                      and not unsafe.search(c["label"])]
            if len(fields) != 1:
                raise Problem("Не нашёл единственного поля поиска. Для анализа напишите «Найди на странице …».")
            query = fill[1].strip(" «»\"“”")
            if not query:
                raise Problem("Введите поисковую фразу.")
            auto = re.match(r"^(?:найди|поищи|ищи|search)\s", task, re.I)
            if auto and len([c for c in buttons if search_button.fullmatch(c["label"])]) != 1:
                raise Problem("Не вижу однозначной кнопки поиска. Можно отдельно выполнить команду «Введи …».")
            return dict(**proposal(fields[0], query, False), search=bool(auto))
        if task == "Нажми кнопку поиска":
            hits = [c for c in buttons if search_button.fullmatch(c["label"])]
            if len(hits) != 1:
                raise Problem("Кнопка поиска изменилась. Проверьте вкладку.")
            return proposal(hits[0], confirm=False)
        click = re.fullmatch(r"(?:нажми(?:те)?|кликни|перейди|открой|click|open)\s+(?:(?:на|кнопку|ссылку|раздел)\s+)*(.+)", task, re.I)
        want = short(click[1] if click else task)
        hits = [c for c in buttons if short(c["label"]) == want]
        if len(hits) == 1:
            c = hits[0]
            simple = (c.get("inline") and expand.match(c["label"])) or search_button.fullmatch(c["label"])
            return proposal(c, confirm=not simple)
        if click:
            if not want or len(hits) > 1:
                raise Problem("Несколько совпадений. Выберите нужный элемент на странице.")
            hits = [c for c in buttons if want in short(c["label"])]
            if len(hits) == 1:
                return proposal(hits[0])
            choices = buttons[:45]
            if choices and not re.search(r'[«“"]', task):
                labels = "\n".join(c["id"] + " " + c["label"] for c in choices)
                number = await ai.ask("Выбери номер ссылки по команде пользователя «" + task +
                                      "». Только номер или -1, если нет совпадений.", labels, 12, baseline=True)
                found = next((c for c in choices if c["id"] == number.strip()), None)
                if found:
                    return proposal(found)
            raise Problem("Не нашёл подходящую ссылку или кнопку чтения. Уточните название.")
        if re.match(r"^(?:исследуй|изучи|узнай|выясни|разберись)\b", task, re.I):
            # Read first. The model may propose one additional public reading
            # control. A human approves it, then a read-only pass answers.
            choices = [c for c in buttons if c["reading"] and not search_button.fullmatch(c["label"])][:35]
            if choices:
                labels = "\n".join(c["id"] + " " + c["label"] for c in choices)
                number = await ai.ask(
                    "Цель пользователя — " + task +
                    ". Если ответа в тексте нет, выбери номер раздела для чтения. Только номер или -1.",
                    "Разделы\n" + labels + "\nТекст страницы\n" + text[:2800], 12, baseline=True)
                found = next((c for c in choices if c["id"] == number.strip()), None)
                if found:
                    return dict(**proposal(found), follow_up=True)
    if not text:
        raise Problem("На странице пока нет доступного текста.")
    answer = await ai.ask(task, text, 360, baseline=True)
    if not answer.strip():
        raise Problem("Модель не дала ответа. Попробуйте задать более конкретный вопрос.")
    return dict(answer=answer.strip())

