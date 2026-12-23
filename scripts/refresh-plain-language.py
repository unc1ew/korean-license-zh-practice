"""Refresh auxiliary Chinese wording without changing the official question banks."""
from pathlib import Path
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parents[1]
BANKS = ('car-old', 'car-new', 'bike-old', 'bike-new')


def signature(question):
    source = [question['stem'], question['choices'], question.get('note', '')]
    return hashlib.sha256(json.dumps(source, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()


TERMS = (
    ('根据《道路交通法》规定，', '按《道路交通法》，'),
    ('根据《道路交通法》，', '按《道路交通法》，'),
    ('根据《汽车损害赔偿保障法》，', '按《汽车损害赔偿保障法》，'),
    ('根据《交通事故处理特例法》，', '按《交通事故处理特例法》，'),
    ('不要求处罚的意思表示', '表示不要求处罚'),
    ('驾驶证行政处分', '对驾照的行政处理'),
    ('驾照行政处分', '对驾照的行政处理'),
    ('不履行行人保护义务', '没有按要求保护行人'),
    ('未履行保护行人义务', '没有按要求保护行人'),
    ('不履行安全驾驶义务', '没有按要求安全驾驶'),
    ('违章罚款缴纳通知单', '违章罚款通知单'),
    ('不属于处罚对象', '不会被处罚'),
    ('不属于罚款对象', '不会被罚款'),
    ('刑事立案的情形', '作为刑事案件立案调查的情况'),
    ('不受刑事处罚', '不会受到刑事处罚'),
    ('不进行处罚', '不会处罚'),
    ('不进行行政处分', '不会作出行政处理'),
    ('处罚特例适用事项', '适用处罚特例的情况'),
    ('救助死伤者等所需的措施', '救助伤亡人员等必要措施'),
    ('取得驾驶证', '取得驾照'),
    ('自取得之日起', '从取得当天起'),
    ('自收到之日起', '从收到当天起'),
    ('自该刑罚确定之日起', '从该刑罚判决确定当天起'),
    ('自驾驶证吊销之日起', '从驾照被吊销当天起'),
    ('自驾照吊销之日起', '从驾照被吊销当天起'),
    ('期限届满后', '期限到期后'),
    ('期限届满前', '期限到期前'),
    ('期限届满', '期限到期'),
    ('定期适应性检查周期', '定期适应性检查的间隔'),
    ('适应性检查', '身体适应性检查'),
    ('身体身体适应性检查', '身体适应性检查'),
    ('血液中的酒精浓度', '血液酒精浓度'),
    ('未满', '不到'),
    ('无正当理由', '没有合理理由'),
    ('无合理理由', '没有合理理由'),
    ('不得已的情况', '确实无法避免的情况'),
    ('不得已事由', '无法避免的原因'),
    ('不可避免的事由', '无法避免的原因'),
    ('不得已的事由', '无法避免的原因'),
    ('执行紧急任务的机动车', '正在执行任务的紧急车辆'),
    ('横向四色信号灯', '横着排列的四盏交通信号灯'),
    ('水平四色信号灯', '横着排列的四盏交通信号灯'),
    ('道路最高限速', '这条道路的最高限速'),
    ('最高限速的基础上减速', '最高限速的基础上把车速降低'),
    ('驶离', '离开'),
    ('驶向', '开向'),
    ('驶近', '靠近'),
    ('驻车及停车', '驻车和临时停车'),
    ('应暂时停车', '应先停下来'),
    ('必须暂时停车', '必须先停下来'),
    ('同乘人', '同车的乘客'),
    ('同乘者', '同车的乘客'),
    ('车辆通行', '车辆通过'),
    ('保持必要的距离', '留出足够的距离'),
    ('防止二次事故', '避免再次发生事故'),
    ('预防二次事故', '避免再次发生事故'),
    ('妨碍交通顺畅', '影响其他车辆正常通行'),
    ('以确保交通顺畅', '让车辆通行更顺畅'),
    ('能够正常驾驶', '能正常开车'),
    ('无法正常驾驶', '没法正常开车'),
    ('可能无法正常驾驶', '可能没法正常开车'),
    ('驾驶机动车时', '开机动车时'),
    ('驾驶汽车时', '开汽车时'),
    ('行驶途中', '行驶过程中'),
    ('行驶过程中', '行驶时'),
    ('驾驶过程中', '开车时'),
    ('在驾驶过程中', '开车时'),
    ('驾驶人', '驾驶员'),
    ('警察公务员', '警察'),
    ('亲自确认', '自己检查确认'),
    ('装载货物', '装货'),
    ('被牵引车', '被拖的车辆'),
    ('制动装置', '刹车装置'),
    ('制动距离', '刹车距离'),
    ('操纵转向盘', '转动方向盘'),
    ('转向方向盘', '方向盘'),
    ('滚动阻力', '车轮滚动时的阻力'),
    ('尽可能', '尽量'),
    ('应当', '应该'),
    ('必须要', '必须'),
    ('若是', '如果是'),
    ('若在', '如果在'),
    ('若有', '如果有'),
    ('若无', '如果没有'),
    ('若已', '如果已经'),
    ('若未', '如果没有'),
    ('若因', '如果因为'),
    ('若被', '如果被'),
    ('若想', '如果想'),
    ('则应', '就应'),
    ('则可', '就可'),
    ('则将', '就会'),
    ('则不', '就不'),
    ('下列选项中哪项说法', '下面哪项说法'),
    ('下列选项中，', ''),
    ('下列选项中', '下面的选项中'),
    ('最不恰当', '最不合适'),
    ('最恰当', '最合适'),
    ('哪项说法有误', '哪句话不对'),
    ('哪项说法正确', '哪句话对'),
    ('哪两项是错的', '哪两项不对'),
    ('哪两项是对的', '哪两项对'),
)


def simplify(text, is_stem=False):
    text = re.sub(r'(?<=[\u3400-\u9fff])[ \t\n]+(?=[\u3400-\u9fff])', '', text or '').strip()
    for before, after in TERMS:
        text = text.replace(before, after)
    text = re.sub(r'根据《([^》]+)》规定[，,]?', r'按《\1》，', text)
    text = re.sub(r'关于(.+?)的(?:说法|说明|描述)中(?=哪)', r'关于\1，', text)
    text = re.sub(r'关于(.+?)的(?:说法|说明|描述)中(?:不正确|错误)的是[？?]$', r'关于\1，哪句话不对？', text)
    text = re.sub(r'关于(.+?)的(?:说法|说明|描述)中正确的是[？?]$', r'关于\1，哪句话对？', text)
    text = text.replace('，，', '，')
    # Add breathing room to long sentences; never turn "not", "only" or number bounds into another claim.
    if len(text) > 75:
        text = re.sub(r'；(?!\n)', '；\n', text)
        text = re.sub(r'。(?=[^\n])', '。\n', text)
    if is_stem:
        text = re.sub(r'，(?:下面|以下|下列)(?=哪)', '，', text)
        text = text.replace('不正确的两项是？', '哪两项不对？').replace('错误的两项是？', '哪两项不对？')
        text = text.replace('正确的两项是？', '哪两项对？')
    return text


def digits(text):
    return sorted(re.findall(r'\d+(?:[.,]\d+)*', text or ''))


def refresh(banks, current_plain, overrides):
    by_signature = {item['signature']: item for item in overrides}
    result = {}
    stats = {'curated': 0, 'changed': 0}
    for bank in BANKS:
        rows = []
        for q, old in zip(banks[bank], current_plain[bank], strict=True):
            stem, choices, note = old
            override = by_signature.get(signature(q))
            new = [simplify(stem, True), [simplify(choice) for choice in choices], simplify(note)]
            if override:
                new[0] = override['stem']
                if 'choices' in override:
                    new[1] = override['choices']
                stats['curated'] += 1
                assert digits(new[0]) == digits(q['stem']), (bank, q['id'], 'stem numbers', digits(new[0]), digits(q['stem']))
                if 'choices' in override:
                    for index, (source, changed) in enumerate(zip(q['choices'], new[1], strict=True)):
                        assert digits(source) == digits(changed), (bank, q['id'], index + 1, 'choice numbers', digits(source), digits(changed))
            else:
                assert digits(new[0]) == digits(stem)
                for source, changed in zip(choices, new[1], strict=True):
                    assert digits(source) == digits(changed)
            assert len(new[1]) == len(q['choices']), (bank, q['id'], 'option count')
            assert all(isinstance(value, str) and value for value in [new[0], *new[1]])
            stats['changed'] += new != list(old)
            rows.append(new)
        result[bank] = rows
    return result, stats


def main():
    banks = {bank: json.loads((ROOT / 'public' / (bank + '.js')).read_text().split(']=', 1)[1].strip().removesuffix(';')) for bank in BANKS}
    path = ROOT / 'public/plain.js'
    # shortcut: Base wording is checked in; regenerate that base first if an official bank is replaced.
    current_plain = json.loads(path.read_text().split('=', 1)[1].strip().removesuffix(';'))
    overrides = json.loads((ROOT / 'data/plain-language-rewrites.json').read_text())
    result, stats = refresh(banks, current_plain, overrides)
    path.write_text('window.LICENSE_PLAIN=' + json.dumps(result, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(json.dumps(stats))


if __name__ == '__main__':
    main()
