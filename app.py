import os
import re
from datetime import date, datetime
import psycopg2
import psycopg2.extras
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'protolab-dev-key')

DATABASE_URL = os.environ.get('DATABASE_URL')


def get_db():
    conn = psycopg2.connect(DATABASE_URL)
    conn.autocommit = True
    return conn


def init_db():
    conn = get_db()
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS prototypes (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            area TEXT NOT NULL CHECK (area IN ('Space', 'Automotive', 'Industrial', 'Other')),
            owner TEXT NOT NULL,
            target_date DATE NOT NULL,
            status TEXT NOT NULL DEFAULT 'DESIGN' CHECK (status IN ('DESIGN', 'BUILD', 'TEST', 'READY'))
        );
    """)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS test_cases (
            id TEXT PRIMARY KEY,
            prototype_id TEXT NOT NULL REFERENCES prototypes(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            type TEXT NOT NULL CHECK (type IN ('FUNCTIONAL', 'ENVIRONMENTAL', 'INTEGRATION')),
            result TEXT NOT NULL DEFAULT 'NOT_RUN' CHECK (result IN ('NOT_RUN', 'PASS', 'FAIL'))
        );
    """)
    cur.close()
    conn.close()


def validate_prototype(data, is_create=True):
    errors = []

    if is_create and not data.get('id', '').strip():
        errors.append('Campo "ID" obbligatorio')

    name = data.get('name', '').strip()
    if not name:
        errors.append('Campo "Nome" obbligatorio')
    elif len(name) < 3:
        errors.append('Il nome deve avere almeno 3 caratteri')

    owner = data.get('owner', '').strip()
    if not owner:
        errors.append('Campo "Owner" obbligatorio')
    elif len(owner) < 2:
        errors.append("L'owner deve avere almeno 2 caratteri")

    area = data.get('area', '')
    if area not in ('Space', 'Automotive', 'Industrial', 'Other'):
        errors.append('Area non valida')

    target_date = data.get('targetDate', '').strip()
    if not target_date:
        errors.append('Campo "Data Target" obbligatorio')
    else:
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', target_date):
            errors.append('La data deve essere nel formato YYYY-MM-DD')
        else:
            try:
                parsed = datetime.strptime(target_date, '%Y-%m-%d').date()
                if parsed < date.today():
                    errors.append('La data target non può essere nel passato')
            except ValueError:
                errors.append('Data non valida')

    if not is_create:
        status = data.get('status', '')
        if status not in ('DESIGN', 'BUILD', 'TEST', 'READY'):
            errors.append('Stato non valido')

    return errors


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/prototypes', methods=['GET'])
def get_prototypes():
    conn = get_db()
    cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
    cur.execute("SELECT * FROM prototypes ORDER BY target_date ASC")
    prototypes = cur.fetchall()
    for p in prototypes:
        cur.execute("SELECT * FROM test_cases WHERE prototype_id = %s ORDER BY id", (p['id'],))
        p['tests'] = cur.fetchall()
        p['target_date'] = str(p['target_date'])
    cur.close()
    conn.close()
    return jsonify(prototypes)


@app.route('/api/prototypes', methods=['POST'])
def create_prototype():
    data = request.json
    errors = validate_prototype(data, is_create=True)
    if errors:
        return jsonify({'error': errors[0], 'errors': errors}), 400

    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute(
            "INSERT INTO prototypes (id, name, area, owner, target_date, status) VALUES (%s, %s, %s, %s, %s, %s)",
            (data['id'].strip(), data['name'].strip(), data['area'], data['owner'].strip(), data['targetDate'], data.get('status', 'DESIGN'))
        )
    except psycopg2.errors.UniqueViolation:
        cur.close()
        conn.close()
        return jsonify({'error': 'ID prototipo già esistente'}), 409
    except psycopg2.errors.CheckViolation as e:
        cur.close()
        conn.close()
        return jsonify({'error': f'Valore non valido: {e}'}), 400
    cur.close()
    conn.close()
    return jsonify({'message': 'Prototipo creato'}), 201


@app.route('/api/prototypes/<proto_id>', methods=['PUT'])
def update_prototype(proto_id):
    data = request.json
    errors = validate_prototype(data, is_create=False)
    if errors:
        return jsonify({'error': errors[0], 'errors': errors}), 400

    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute(
            "UPDATE prototypes SET name=%s, area=%s, owner=%s, target_date=%s, status=%s WHERE id=%s",
            (data['name'].strip(), data['area'], data['owner'].strip(), data['targetDate'], data['status'], proto_id)
        )
        if cur.rowcount == 0:
            cur.close()
            conn.close()
            return jsonify({'error': 'Prototipo non trovato'}), 404
    except psycopg2.errors.CheckViolation as e:
        cur.close()
        conn.close()
        return jsonify({'error': f'Valore non valido: {e}'}), 400
    cur.close()
    conn.close()
    return jsonify({'message': 'Prototipo aggiornato'})


@app.route('/api/prototypes/<proto_id>', methods=['DELETE'])
def delete_prototype(proto_id):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("DELETE FROM prototypes WHERE id=%s", (proto_id,))
    if cur.rowcount == 0:
        cur.close()
        conn.close()
        return jsonify({'error': 'Prototipo non trovato'}), 404
    cur.close()
    conn.close()
    return jsonify({'message': 'Prototipo eliminato'})


@app.route('/api/prototypes/<proto_id>/tests', methods=['POST'])
def create_test(proto_id):
    data = request.json
    required = ['id', 'title', 'type']
    for field in required:
        if not data.get(field):
            return jsonify({'error': f'Campo "{field}" obbligatorio'}), 400

    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute(
            "INSERT INTO test_cases (id, prototype_id, title, type, result) VALUES (%s, %s, %s, %s, %s)",
            (data['id'], proto_id, data['title'], data['type'], data.get('result', 'NOT_RUN'))
        )
    except psycopg2.errors.ForeignKeyViolation:
        cur.close()
        conn.close()
        return jsonify({'error': 'Prototipo non trovato'}), 404
    except psycopg2.errors.UniqueViolation:
        cur.close()
        conn.close()
        return jsonify({'error': 'ID test già esistente'}), 409
    except psycopg2.errors.CheckViolation as e:
        cur.close()
        conn.close()
        return jsonify({'error': f'Valore non valido: {e}'}), 400
    cur.close()
    conn.close()
    return jsonify({'message': 'Test case creato'}), 201


@app.route('/api/prototypes/<proto_id>/tests/<test_id>', methods=['PUT'])
def update_test(proto_id, test_id):
    data = request.json
    required = ['title', 'type', 'result']
    for field in required:
        if not data.get(field):
            return jsonify({'error': f'Campo "{field}" obbligatorio'}), 400

    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute(
            "UPDATE test_cases SET title=%s, type=%s, result=%s WHERE id=%s AND prototype_id=%s",
            (data['title'], data['type'], data['result'], test_id, proto_id)
        )
        if cur.rowcount == 0:
            cur.close()
            conn.close()
            return jsonify({'error': 'Test case non trovato'}), 404
    except psycopg2.errors.CheckViolation as e:
        cur.close()
        conn.close()
        return jsonify({'error': f'Valore non valido: {e}'}), 400
    cur.close()
    conn.close()
    return jsonify({'message': 'Test case aggiornato'})


@app.route('/api/prototypes/<proto_id>/tests/<test_id>', methods=['DELETE'])
def delete_test(proto_id, test_id):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("DELETE FROM test_cases WHERE id=%s AND prototype_id=%s", (test_id, proto_id))
    if cur.rowcount == 0:
        cur.close()
        conn.close()
        return jsonify({'error': 'Test case non trovato'}), 404
    cur.close()
    conn.close()
    return jsonify({'message': 'Test case eliminato'})


WORKFLOW = ['DESIGN', 'BUILD', 'TEST', 'READY']


def compute_readiness(tests):
    total = len(tests)
    passed = sum(1 for t in tests if t['result'] == 'PASS')
    failed = sum(1 for t in tests if t['result'] == 'FAIL')
    not_run = sum(1 for t in tests if t['result'] == 'NOT_RUN')
    readiness = round(passed / total * 100) if total > 0 else 0
    return total, passed, failed, not_run, readiness


def check_gate(tests):
    total, passed, failed, not_run, readiness = compute_readiness(tests)
    reasons = []
    if total == 0:
        reasons.append('Almeno 1 test deve essere presente')
    if readiness < 80:
        reasons.append(f'Readiness insufficiente ({readiness}% — richiesto ≥ 80%)')
    if failed > 0:
        reasons.append(f'{failed} test in stato FAIL (richiesto: nessun FAIL)')
    gate_passed = len(reasons) == 0
    return gate_passed, reasons, readiness, total, passed, failed, not_run


@app.route('/api/prototypes/<proto_id>/readiness', methods=['GET'])
def get_readiness(proto_id):
    conn = get_db()
    cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
    cur.execute("SELECT * FROM prototypes WHERE id=%s", (proto_id,))
    proto = cur.fetchone()
    if not proto:
        cur.close()
        conn.close()
        return jsonify({'error': 'Prototipo non trovato'}), 404

    cur.execute("SELECT * FROM test_cases WHERE prototype_id=%s", (proto_id,))
    tests = cur.fetchall()
    cur.close()
    conn.close()

    gate_passed, reasons, readiness, total, passed, failed, not_run = check_gate(tests)

    if gate_passed:
        gate_message = 'Tutti i requisiti soddisfatti — prototipo pronto!'
    elif total == 0:
        gate_message = 'Nessun test definito'
    else:
        gate_message = '; '.join(reasons)

    return jsonify({
        'prototype_id': proto_id,
        'total_tests': total,
        'passed': passed,
        'failed': failed,
        'not_run': not_run,
        'readiness_percent': readiness,
        'gate_passed': gate_passed,
        'gate_reasons': reasons,
        'gate_message': gate_message
    })


@app.route('/api/prototypes/<proto_id>/advance', methods=['POST'])
def advance_prototype(proto_id):
    conn = get_db()
    cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
    cur.execute("SELECT * FROM prototypes WHERE id=%s", (proto_id,))
    proto = cur.fetchone()
    if not proto:
        cur.close()
        conn.close()
        return jsonify({'error': 'Prototipo non trovato'}), 404

    current = proto['status']
    if current == 'READY':
        cur.close()
        conn.close()
        return jsonify({'message': 'Il prototipo è già nello stato READY', 'status': 'READY'}), 200

    idx = WORKFLOW.index(current)
    next_status = WORKFLOW[idx + 1]

    if next_status == 'READY':
        cur.execute("SELECT * FROM test_cases WHERE prototype_id=%s", (proto_id,))
        tests = cur.fetchall()
        gate_passed, reasons, readiness, total, passed, failed, not_run = check_gate(tests)
        if not gate_passed:
            cur.close()
            conn.close()
            return jsonify({
                'error': 'Impossibile avanzare a READY: gate non superato',
                'gate_reasons': reasons,
                'readiness_percent': readiness
            }), 400

    cur.execute("UPDATE prototypes SET status=%s WHERE id=%s", (next_status, proto_id))
    cur.close()
    conn.close()
    return jsonify({
        'message': f'Stato avanzato da {current} a {next_status}',
        'previous_status': current,
        'status': next_status
    })


with app.app_context():
    init_db()

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
