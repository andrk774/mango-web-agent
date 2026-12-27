"""Conservative bilingual copy editing. Reviewable rules, no model calls."""
import re
from collections import Counter

MODES={'lint':'Разбор штампов','plain':'Ясный русский','voice':'Бережная редактура RU / EN'}
RU=[
 ('на данный момент','сейчас'),('в настоящее время','сейчас'),
 ('в целях обеспечения','для обеспечения'),('в случае если','если'),
 ('при помощи','с помощью'),('по причине того, что','потому что'),
 ('в связи с тем, что','поскольку'),('на регулярной основе','регулярно'),
 ('в кратчайшие сроки','как можно скорее'),('с целью получения','для получения'),
 ('имеется возможность','можно'),('осуществляется тестирование','идёт тестирование'),
 ('находится на этапе тестирования','проходит тестирование'),
 ('на постоянной основе','постоянно'),('в данный момент','сейчас'),
 ('для осуществления настройки интеграции','чтобы настроить интеграцию,'),
 ('необходимо произвести подключение api-ключа','нужно подключить API-ключ'),
 ('необходимо осуществить настройку параметров','нужно настроить параметры')]
EN=[('in order to','to'),('at this point in time','now'),('due to the fact that','because'),
    ('on a regular basis','regularly'),('in the event that','if'),('a large number of','many'),
    ('has the ability to','can'),('prior to','before'),('at the present time','now')]
WARN=[
 (r'\b(?:важно (?:понимать|отметить)|стоит отметить|в современном мире|it is (?:important|worth) (?:to note|noting)|in today.s world)\b','Начните сразу с основной мысли.'),
 (r'\b(?:эксперты (?:считают|говорят)|исследования показывают|учёные доказали|experts agree|studies show)\b','Уточните источник утверждения.'),
 (r'\b(?:не просто|это не только|not just|not only)\b','Проверьте, добавляет ли противопоставление смысл.'),
 (r'\b(?:уникальн\w*|революционн\w*|инновационн\w*|беспрецедентн\w*|game.changer|revolutionary|cutting.edge|seamless)\b','Замените рекламную оценку проверяемым свойством.'),
 (r'\b(?:отличный вопрос|давайте разберёмся|great question|let.s dive in)\b','Проверьте, нужно ли вводное обращение.')]
FIXED=re.compile(r'^(?:[>|#]|[-+*]\s|\d+[.)]\s|[{\[])|[|«»“”"\x60<>]|https?://|www\.|@|(?:\b(?:обязан\w*|запрещ\w*|долж\w*|shall|must|пункт|приказываю)\b)',re.I)
WORDS=re.compile(r"[^\W_]+(?:[-’'][^\W_]+)*")
def metrics(src):
    sizes=[len(WORDS.findall(s)) for s in re.split(r'[.!?…。]+|\n+',src)]
    words=sum(sizes)
    return dict(words=words,mean=round(words/max(1,sum(bool(n) for n in sizes)),1))

def proposal(line,mode,compact):
    reasons=[reason for pattern,reason in WARN if re.search(pattern,line,re.I)]
    if len(WORDS.findall(line))>32:reasons.append('Проверьте длину предложений.')
    result=line
    if mode=='plain' or compact:
        opening=r'Отличный вопрос! |Давайте разберёмся\. '
        if compact:opening+='|Great question! '
        result=re.sub(r'^(\s*)(?:'+opening+r')(?=[А-ЯЁA-Z])',r'\1',line)
        if result!=line:
            reasons=[r for r in reasons if 'вводное обращение' not in r]+['Убрано вводное обращение.']
    def replace(match):
        raw=match.group()
        if raw.isupper() or not raw.replace('API','api')[1:].islower():return raw
        return new[0].upper()+new[1:] if raw[0].isupper() else new
    lower=result.lower()
    for old,new in RU+(EN if mode!='plain' else []):
        if old not in lower:continue
        pattern=r'\b'+re.escape(old)+r'\b'
        if new.endswith(','):pattern+=r'(?= необходимо\b)'
        updated=re.sub(pattern,replace,result,flags=re.I)
        if updated!=result:
            reasons.append('Сократите оборот «'+old+'».')
            result=updated
    if mode=='lint':result=line
    return result,reasons

def preview(body,mode,sample=''):
    if mode not in MODES or not (0<len(body)<=60000 and len(sample)<=6000):
        raise ValueError('Проверьте размер и режим редактора')
    before=metrics(body)
    target=metrics(sample) if sample.strip() else None
    compact=bool(mode=='voice' and target and target['words']>=5 and target['mean']<before['mean'])
    lines=body.split('\n')
    changes=[]
    repeats=Counter()
    fence=''
    for idx,line in enumerate(lines):
        token=line.lstrip()[:3]
        if fence:
            if token==fence:fence=''
            continue
        if token in ('~~~','\x60\x60\x60'):
            fence=token
            continue
        if not line.strip() or line.startswith(('    ','\t')) or FIXED.search(line.lstrip()):continue
        result,reasons=proposal(line,mode,compact)
        key=line.strip().casefold()
        repeats[key]+=1
        if repeats[key]>1:reasons.append('Строка повторяется. Проверьте, нужен ли повтор.')
        if mode=='voice' and target and len(WORDS.findall(line))>max(10,2*target['mean']):
            reasons.append('Строка длиннее обычного предложения из образца.')
        if reasons:
            changes.append(dict(index=idx,value=result,reasons=list(dict.fromkeys(reasons))))
            lines[idx]=result
    value='\n'.join(lines)
    return dict(changes=changes,before=before,after=metrics(value),target=target,compact=compact,value=value)

def edit(body,mode):
    report=preview(body,mode)
    if mode!='lint':return report['value']
    return '\n'.join(str(v['index']+1)+'. '+' '.join(v['reasons']) for v in report['changes'][:100]) or 'По встроенным правилам замечаний нет.'
