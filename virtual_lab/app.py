"""Локальная Flask-версия «Виртуального кабинета».
Запуск: python app.py → http://127.0.0.1:5000.
Используются только Flask, стандартная библиотека Python и Three.js через CDN.
Результаты хранятся в data/lab.json и разделяются по анонимной cookie браузера.
"""
from __future__ import annotations
import io
import json
import math
import os
import re
import threading
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from flask import Flask, g, jsonify, render_template, request, send_file

BASE = Path(__file__).resolve().parent
app = Flask(__name__, template_folder=str(BASE / 'templates'), static_folder=str(BASE / 'static'))
app.config['JSON_AS_ASCII'] = False
app.secret_key = os.environ.get('FLASK_SECRET_KEY', uuid.uuid4().hex)
DATA_FILE = BASE / 'data' / 'lab.json'
LOCK = threading.RLock()
LESSONS = json.loads((BASE / 'static' / 'js' / 'experiments.json').read_text(encoding='utf-8'))
EXPERIMENTS = {e['id']: e for e in LESSONS['experiments']}
SUBJECTS = {s['id']: s for s in LESSONS['subjects']}
CATALOG = LESSONS['sandboxCatalog']
DEFAULT_EXPERIMENT = {'physics': 'ohm', 'chemistry': 'neutralization', 'informatics': 'logic-and'}


def now():
    return datetime.now(timezone.utc).isoformat()


def load_store():
    with LOCK:
        if not DATA_FILE.exists():
            return {'profiles': {}, 'sessions': {}}
        try:
            return json.loads(DATA_FILE.read_text(encoding='utf-8'))
        except (json.JSONDecodeError, OSError):
            return {'profiles': {}, 'sessions': {}}


def write_store(store):
    with LOCK:
        DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        temp = DATA_FILE.with_suffix('.tmp')
        temp.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding='utf-8')
        temp.replace(DATA_FILE)


@app.before_request
def identify_student():
    existing = request.cookies.get('lab-session', '')
    g.session_id = existing if re.fullmatch(r'[0-9a-fA-F-]{36}', existing) else str(uuid.uuid4())


@app.after_request
def set_session_cookie(response):
    response.set_cookie('lab-session', g.session_id, max_age=31536000, httponly=True, samesite='Lax')
    return response


def student_profile(store, sid):
    return store['profiles'].setdefault(sid, {'name': 'Ученик', 'grade': 8})


def fmt(number):
    return f'{number:.3f}'.rstrip('0').rstrip('.').replace('.', ',')


def logic(op, a, b=0):
    a, b = bool(a), bool(b)
    return int((a or b) if op == 'or' else (not a) if op == 'not' else (a != b) if op == 'xor' else (a and b))


def calculate(exp, p, operation='and'):
    """Серверный расчёт учебной модели. Все значения ограничены ползунками."""
    value, unit, label, details = 0, '', 'Результат', []
    status, tone, display = 'Расчёт выполнен. Сравни результат с исходными параметрами.', 'info', None
    a, b, m, v, u, r, t = p.get('a', 0), p.get('b', 0), p.get('m', 0), max(0.00001, p.get('v', 1)), p.get('u', 0), max(0.001, p.get('r', 1)), p.get('t', 0)
    kind = exp['kind']
    if kind == 'force': value, unit, label = m*a, 'Н', 'Сила F'
    elif kind == 'density': value, unit, label = m/v, 'г/см³', 'Плотность ρ'
    elif kind == 'pressure': value, unit, label = p.get('f', 0)/max(0.00001, p.get('s', 1)/10000), 'Па', 'Давление p'
    elif kind == 'buoyancy':
        value, unit, label = p.get('p', 0)*9.81*v/1000, 'Н', 'Выталкивающая сила'
        details = [{'label': 'Состояние тела', 'value': 'Плавает' if p.get('p', 0) >= p.get('rho', 0) else 'Тонет'}]
        status = 'Плотность тела меньше плотности жидкости: тело плавает.' if p.get('p', 0) >= p.get('rho', 0) else 'Тело тонет, если его плотность больше плотности жидкости.'
        tone = 'success' if p.get('p', 0) >= p.get('rho', 0) else 'info'
    elif kind == 'ohm':
        value, unit, label = u/r, 'А', 'Сила тока I'
        details = [{'label': 'Мощность P', 'value': f'{fmt(u*u/r)} Вт'}, {'label': 'Сопротивление R', 'value': f'{fmt(r)} Ом'}]
        status, tone = ('Ток выше условного предела лампы 3 А. В реальном опыте это перегрузка.', 'warning') if value > 3 else ('Цепь замкнута. Лампа светится согласно силе тока.', 'success')
    elif kind == 'series':
        total, value, unit, label = p.get('r1', 1)+p.get('r2', 1), u/(p.get('r1', 1)+p.get('r2', 1)), 'А', 'Ток в цепи I'
        details = [{'label': 'Общее сопротивление', 'value': f'{fmt(total)} Ом'}, {'label': 'Напряжение на R₁', 'value': f'{fmt(value*p.get("r1", 1))} В'}]
    elif kind == 'parallel': value, unit, label = u/p.get('r1', 1)+u/p.get('r2', 1), 'А', 'Общий ток I'
    elif kind == 'heat': value, unit, label = 4200*m*p.get('dt', 0)/1000, 'кДж', 'Количество теплоты Q'
    elif kind == 'newton': value, unit, label = p.get('f', 0)/max(0.0001, m), 'м/с²', 'Ускорение a'
    elif kind == 'circular': value, unit, label = p.get('v', 0)**2/max(0.001, p.get('r', 1)), 'м/с²', 'Центростремительное ускорение'
    elif kind == 'magnetic': value, unit, label = p.get('b', 0)*p.get('i', 0)*p.get('l', 0), 'Н', 'Сила Ампера F'
    elif kind == 'kinematics': value, unit, label = p.get('v', 0)*t+a*t*t/2, 'м', 'Путь s'
    elif kind == 'molecules': value, unit, label = p.get('n', 0)*8.314*t/max(0.001, v/1000)/1000, 'кПа', 'Давление газа p'
    elif kind == 'efficiency': value, unit, label = max(0, (p.get('t1', 0)-p.get('t2', 0))/max(1, p.get('t1', 1))*100), '%', 'Предельный КПД η'
    elif kind == 'charge': value, unit, label = p.get('q', 0)*1e-6*p.get('e', 0)/max(0.00001, p.get('m', 1)*1e-3), 'м/с²', 'Ускорение заряда'
    elif kind == 'period':
        value, unit, label = 2*math.pi*math.sqrt(p.get('l', 1)*p.get('c', 0)/1e6), 'с', 'Период колебаний T'
        details = [{'label': 'Частота ν', 'value': f'{fmt(1/max(1e-12, value))} Гц'}]
    elif kind == 'wave': value, unit, label = p.get('v', 0)/max(0.0001, p.get('lambda', 1)), 'Гц', 'Частота волны ν'
    elif kind == 'lens':
        denominator = 1/max(0.0001, p.get('f', 1))-1/max(0.0001, p.get('d', 1))
        value, unit, label = (0 if abs(denominator)<1e-5 else 1/denominator), 'см', 'Расстояние до изображения f'
        if abs(denominator)<1e-5: display, status = '∞', 'Предмет в фокусе: лучи выходят параллельно.'
    elif kind == 'photon': value, unit, label = 6.62607015e-34*p.get('f', 0)*1e12/1.602176634e-19, 'эВ', 'Энергия фотона E'
    elif kind == 'phase':
        display, label, value = ('Твёрдое' if t<p.get('mp', 0) else 'Жидкое'), 'Состояние вещества', t
        details = [{'label': 'Температура', 'value': f'{fmt(t)} °C'}, {'label': 'Точка плавления', 'value': f'{fmt(p.get("mp", 0))} °C'}]
    elif kind == 'mixture': value, unit, label = m*(1-p.get('loss', 0)/100), 'г', 'Масса чистого вещества'
    elif kind == 'combination': value, unit, label, tone = m*40.304/48.608, 'г', 'Масса оксида магния', 'success'
    elif kind == 'decomposition': value, unit, label, tone = m*0.44, 'г', 'Масса углекислого газа', 'success'
    elif kind == 'oxide': value, unit, label, tone = m*74.093/56.077, 'г', 'Масса гидроксида кальция', 'success'
    elif kind == 'neutralization':
        amount = (p.get('ca', 0)-p.get('cb', 0))*v/1000
        concentration = abs(amount)/(2*v/1000)
        value, unit, label = (7 if concentration<1e-7 else -math.log10(concentration) if amount>0 else 14+math.log10(concentration)), 'pH', 'Кислотность раствора'
        details = [{'label': 'Индикатор', 'value': 'Розовый' if value>7.1 else 'Бесцветный'}, {'label': 'Среда', 'value': 'Нейтральная' if abs(value-7)<0.1 else 'Щелочная' if value>7 else 'Кислая'}]
        status, tone = 'Раствор нейтрализован.' if abs(value-7)<0.1 else 'В растворе избыток щёлочи. Индикатор розовеет.' if value>7 else 'В растворе избыток кислоты.', 'success'
    elif kind == 'salt': value, unit, label = m*0.2*(1-p.get('loss', 0)/100), 'г', 'Масса кристаллов соли'
    elif kind == 'precipitation': value, unit, label, tone = min(a, b)*v/1000*233.39*1000, 'мг', 'Масса осадка BaSO₄', 'success'
    elif kind == 'metal': value, unit, label, tone = min(m/65.38, p.get('c', 0)*v/1000)*63.546, 'г', 'Масса выделившейся меди', 'success'
    elif kind == 'combustion': value, unit, label, tone = m*88/46, 'г', 'Масса образовавшегося CO₂', 'success'
    elif kind == 'hydrocarbon':
        n = max(1, round(p.get('n', 1))); value, unit, label = 12*n+2*n+2, 'г/моль', 'Молярная масса'
        details = [{'label': 'Формула', 'value': f'C{n}H{2*n+2}'}]
    elif kind == 'polymer': value, unit, label = max(0, min(100, 60+p.get('branch', 0)*0.5-p.get('n', 0)*0.03)), '%', 'Условная гибкость'
    elif kind == 'equilibrium': value, label = math.exp(-p.get('dh', 0)*1000/8.314*(1/max(1, t)-1/300)), 'Константа равновесия K'
    elif kind == 'electrolysis': value, unit, label, tone = p.get('i', 0)*t*60*63.546/(2*96485), 'г', 'Масса выделившейся меди', 'success'
    elif kind == 'ph': value, unit, label, display = -math.log10(max(1e-7, p.get('c', 0.0001))), 'pH', 'Водородный показатель', fmt(-math.log10(max(1e-7, p.get('c', 0.0001))))
    elif kind == 'rate': value, unit, label = math.exp(p.get('ea', 0)*1000/8.314*(1/300-1/max(1, t))), '×', 'Относительная скорость'
    elif kind in ('and', 'or', 'not', 'xor'):
        op = operation if exp['id']=='truth-table' else kind
        value, label = logic(op, a, b), 'Результат Q'
        details = [{'label': 'Вход A', 'value': str(round(a))}] + ([] if op=='not' else [{'label': 'Вход B', 'value': str(round(b))}])
        status, tone = 'На выходе активный сигнал.' if value else 'На выходе логический ноль.', 'success' if value else 'info'
    elif kind == 'binary':
        value, label, display = round(a)*16+round(b), 'Десятичное число', str(round(a)*16+round(b))
        details = [{'label': 'Двоичный код', 'value': f'{round(a):04b} {round(b):04b}'}]
    elif kind == 'addition': value, label, display, tone = a+b, 'Сумма S', str(a+b), 'success'
    elif kind == 'search': value, label = math.ceil(math.log2(max(2, round(p.get('n', 2))))), 'Максимум сравнений'
    elif kind == 'square': value, label = a*a, 'Значение y'
    elif kind == 'robot': value, unit, label, tone = p.get('v', 0)*t, 'м', 'Пройденный путь s', 'success'
    elif kind == 'sort': value, label = min(p.get('n', 2)*(p.get('n', 2)-1)/2, p.get('inversions', 0)), 'Количество обменов'
    elif kind == 'condition': value, label, display, tone = max(a, b), 'Наибольшее число', str(max(a, b)), 'success'
    elif kind == 'network': value, unit, label = p.get('size', 0)/max(0.0001, p.get('speed', 1)), 'с', 'Время передачи t'
    elif kind == 'factorial': value, label, display = math.factorial(max(1, round(p.get('n', 1)))), 'Факториал n!', str(math.factorial(max(1, round(p.get('n', 1)))))
    elif kind == 'adc':
        levels = 2**round(p.get('bits', 10))-1
        value, label = round(p.get('v', 0)/5*levels), 'Цифровой код'
        details = [{'label': 'Число уровней', 'value': str(levels+1)}]
    return dict(value=value, displayValue=display, unit=unit, label=label, details=details, status=status, tone=tone)


def joined(items, connections, types):
    selected = [i for i in items if i['type'] in types]
    if len({i['type'] for i in selected}) != len(set(types)): return False
    visited = {selected[0]['id']}
    for _ in items:
        for c in connections:
            if c['from'] in visited: visited.add(c['to'])
            if c['to'] in visited: visited.add(c['from'])
    return all(i['id'] in visited for i in selected)


def evaluate_sandbox(subject, items, connections, a=1, b=1):
    result = dict(title='Поле готово к открытиям', message='Соедини элементы и наблюдай результат.', tone='info', litIds=[], mixedIds=[])
    if subject == 'physics':
        closed = all(i.get('closed', True) for i in items if i['type']=='switch')
        circuit = joined(items, connections, ['battery', 'resistor', 'lamp']) and closed
        motor = joined(items, connections, ['battery', 'motor']) and closed
        lit = circuit or motor
        result.update(title='Цепь работает!' if circuit else 'Мотор работает!' if motor else 'Цепь пока не замкнута', message='Батарейка, резистор и лампа соединены. Электрический ток вызывает свечение лампы.' if circuit else 'Источник тока и мотор образуют замкнутую цепь.' if motor else 'Для свечения нужны соединённые батарейка, резистор и лампочка. Проверь соединения и ключ.', tone='success' if lit else 'info', value='Лампа светится' if circuit else 'Мотор вращается' if motor else None, effect='light' if circuit else None, litIds=[i['id'] for i in items if i['type'] in ('lamp', 'motor')] if lit else [])
    elif subject == 'chemistry':
        reagents = [i for i in items if any(d['type']==i['type'] and d.get('reagent') for d in CATALOG['chemistry'])]
        pair = next(([i for i in reagents if i['id'] in (c['from'], c['to'])] for c in reversed(connections) if any(i['id']==c['from'] for i in reagents) and any(i['id']==c['to'] for i in reagents)), None)
        if pair:
            types = {i['type'] for i in pair}
            result.update(title='Реагенты соединены', message='Выраженной реакции в этой паре нет. Попробуй кислоту и щёлочь.', tone='info', effect='reaction', mixedIds=[i['id'] for i in pair], color='#a5bed0')
            if {'acid', 'base'}<=types: result.update(title='Нейтрализация', message='Кислота и щёлочь реагируют. Раствор становится нейтральным.', tone='success', value='pH ≈ 7', color='#83cbb6')
            elif {'acid', 'carbonate'}<=types: result.update(title='Выделяется углекислый газ', message='Кислота реагирует с гидрокарбонатом натрия. В модели видны пузырьки углекислого газа.', tone='success', value='CO₂↑', color='#afd0db')
            elif {'barium', 'sulfate'}<=types: result.update(title='Образовался осадок', message='Ионы бария и сульфата образуют белый осадок BaSO₄.', tone='success', value='BaSO₄↓', color='#d7dce6')
            elif {'oxide', 'water'}<=types: result.update(title='Получено основание', message='Оксид кальция и вода образуют Ca(OH)₂. В реальном опыте выделяется много тепла.', tone='success', value='Ca(OH)₂', color='#dba0b9')
            elif {'acid', 'oxide'}<=types: result.update(title='Выделяется тепло', message='Основный оксид реагирует с кислотой. Модель показывает перемешивание.', tone='success', color='#e9aa91')
            elif {'base', 'water'}<=types: result.update(title='Приготовлен раствор щёлочи', message='Индикатор в щелочной среде становится розовым.', tone='success', color='#d795b6')
        else:
            result.update(title='Выбери два реагента', message='Добавь кислоту и щёлочь или хлорид бария и сульфат натрия. Соединяй элементы нажатием.')
    else:
        gate = next((i for i in items if i['type'] in ('and', 'or', 'not')), None)
        if gate:
            types = ['inputA', gate['type']] + ([] if gate['type']=='not' else ['inputB'])
            connected = joined(items, connections, types)
            value = logic(gate['type'], a, b)
            result.update(title='Логическая схема работает' if connected else 'Проверь соединения схемы', message=f'A = {a} → Q = {value}. Меняй логические входы.' if connected else 'Соедини входы A и B с логическим элементом. Для НЕ достаточно A.', tone='success' if connected else 'info', effect='logic' if connected else None, value=f'Q = {value}' if connected else None, litIds=[i['id'] for i in items if i['id']==gate['id'] or (i['type']=='led' and joined(items, connections, [gate['type'], 'led']))] if connected and value else [])
        else:
            robot = joined(items, connections, ['robot', 'sensor', 'infoMotor']) or joined(items, connections, ['variable', 'condition', 'loop', 'robot'])
            result.update(title='Робот собран!' if robot else 'Схема ждёт свой первый сигнал', message='Соединённые модули работают. Колёса вращаются.' if robot else 'Добавь входы A и B и элемент И. Также можно собрать робота, датчик и мотор.', tone='success' if robot else 'info', effect='robot' if robot else None)
    return result


@app.route('/')
def index():
    return render_template('index.html', page='home', subjects=LESSONS['subjects'], experiments=LESSONS['experiments'])


def subject_page(subject):
    if subject not in SUBJECTS: return render_template('error.html', page='error'), 404
    experiment_id = request.args.get('experiment', DEFAULT_EXPERIMENT[subject])
    if experiment_id not in EXPERIMENTS or EXPERIMENTS[experiment_id]['subject'] != subject: experiment_id = DEFAULT_EXPERIMENT[subject]
    return render_template(subject+'.html', page=subject, subject=subject, experiment_id=experiment_id, mode=request.args.get('mode', 'experiment'), subject_name=SUBJECTS[subject]['name'])


@app.route('/physics')
def physics(): return subject_page('physics')

@app.route('/chemistry')
def chemistry(): return subject_page('chemistry')

@app.route('/informatics')
def informatics(): return subject_page('informatics')

@app.route('/sandbox')
def sandbox():
    subject = request.args.get('subject', 'physics')
    if subject not in SUBJECTS: subject = 'physics'
    return render_template('sandbox.html', page='sandbox', subject=subject, subject_name=SUBJECTS[subject]['name'])

@app.route('/experiments')
def experiment_catalog():
    return render_template('experiments.html', page='experiments', initial_subject=request.args.get('subject', 'all'), initial_saved=request.args.get('filter')=='saved')

@app.route('/journal')
def journal(): return render_template('journal.html', page='journal')


@app.route('/api/health')
def health(): return jsonify(ok=True)


@app.route('/api/labs', methods=['GET', 'POST', 'DELETE'])
def labs_api():
    sid = g.session_id
    try:
        body = request.get_json(silent=True) or {}
        with LOCK:
            store = load_store()
            profile = student_profile(store, sid)
            history = store['sessions'].setdefault(sid, {'runs': [], 'savedIds': []})
            if request.method=='GET':
                return jsonify(runs=list(reversed(history['runs'][-200:])), savedIds=history['savedIds'], **profile)
            if request.method=='DELETE':
                history['runs'] = []
                write_store(store)
                return jsonify(ok=True)
            action = body.get('action')
            if action=='run':
                exp = EXPERIMENTS.get(body.get('experimentId'))
                if not exp: return jsonify(error='Эксперимент не найден'), 400
                parameters = {}
                for param in exp['parameters']:
                    number = body.get('parameters', {}).get(param['key'])
                    if isinstance(number, bool) or not isinstance(number, (int, float)) or not math.isfinite(number) or not param['min']<=number<=param['max']:
                        return jsonify(error='Параметры вне допустимого диапазона'), 400
                    parameters[param['key']] = number
                op = body.get('operation', 'and')
                op = op if op in ('and', 'or', 'not', 'xor') else 'and'
                run = dict(id=str(uuid.uuid4()), experimentId=exp['id'], subject=exp['subject'], title=exp['title'], parameters=parameters, result=calculate(exp, parameters, op), createdAt=now())
                history['runs'].append(run)
                write_store(store)
                return jsonify(run=run)
            if action=='bookmark':
                experiment_id = body.get('experimentId')
                if experiment_id not in EXPERIMENTS: return jsonify(error='Эксперимент не найден'), 400
                saved = experiment_id not in history['savedIds']
                if saved: history['savedIds'].append(experiment_id)
                else: history['savedIds'].remove(experiment_id)
                write_store(store)
                return jsonify(saved=saved, experimentId=experiment_id)
            if action=='profile':
                name, grade = str(body.get('name', '')).strip()[:40], body.get('grade')
                if not name or isinstance(grade, bool) or not isinstance(grade, int) or not 7<=grade<=11: return jsonify(error='Укажи имя и класс от 7 до 11'), 400
                profile.update(name=name, grade=grade)
                write_store(store)
                return jsonify(**profile)
            if action=='sandboxRun':
                subject = body.get('subject')
                if subject not in SUBJECTS or not isinstance(body.get('items'), list) or len(body['items'])>40: return jsonify(error='Некорректное поле'), 400
                definitions = {d['type'] for d in CATALOG[subject]}
                items = []
                for item in body['items']:
                    if not isinstance(item, dict) or item.get('type') not in definitions: return jsonify(error='Неизвестный элемент'), 400
                    items.append(dict(id=str(item.get('id', ''))[:100], type=item['type'], x=max(-4, min(4, float(item.get('x', 0)))), z=max(-3, min(3, float(item.get('z', 0)))), closed=item.get('closed') is not False))
                valid_ids = {i['id'] for i in items}
                connections = [dict(from_=c['from'], to=c['to']) for c in body.get('connections', []) if isinstance(c, dict) and c.get('from') in valid_ids and c.get('to') in valid_ids and c.get('from')!=c.get('to')]
                connections = [{'from': c['from_'], 'to': c['to']} for c in connections[:100]]
                a, b = int(bool(body.get('a', 1))), int(bool(body.get('b', 1)))
                evaluated = evaluate_sandbox(subject, items, connections, a, b)
                stored = dict(value=int(bool(evaluated.get('value'))), displayValue=evaluated.get('value'), unit='', label=evaluated['title'], details=[{'label': 'Сообщение', 'value': evaluated['message']}, {'label': 'Элементов', 'value': str(len(items))}, {'label': 'Соединений', 'value': str(len(connections))}], status=evaluated['message'], tone=evaluated['tone'])
                run = dict(id=str(uuid.uuid4()), experimentId='sandbox-'+subject, subject=subject, title='Конструктор · '+SUBJECTS[subject]['name'], parameters=dict(elements=len(items), connections=len(connections), a=a, b=b), result=stored, createdAt=now())
                history['runs'].append(run)
                write_store(store)
                return jsonify(run=run)
            return jsonify(error='Неизвестное действие'), 400
    except (ValueError, TypeError, KeyError) as error:
        return jsonify(error='Некорректные данные: '+str(error)), 400


@app.route('/download')
def download():
    """Скачивание чистого проекта без локального журнала и временных файлов."""
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as zipped:
        for path in BASE.rglob('*'):
            if path.is_file() and 'data' not in path.parts and '__pycache__' not in path.parts and path.suffix not in ('.pyc', '.tmp'):
                zipped.write(path, Path('virtual_lab')/path.relative_to(BASE))
    archive.seek(0)
    return send_file(archive, as_attachment=True, download_name='virtual-lab.zip', mimetype='application/zip')


@app.errorhandler(404)
def not_found(error): return render_template('error.html', page='error'), 404


if __name__ == '__main__':
    print('\nВиртуальный кабинет — локальная 3D-лаборатория')
    print('Открой http://127.0.0.1:5000\n')
    app.run(host='127.0.0.1', port=5000, debug=False)
