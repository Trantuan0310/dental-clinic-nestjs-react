"""Lược đồ toàn bộ cơ sở dữ liệu (chỉ tên bảng) từ backend/prisma/schema.prisma.

    python3 sinh-luoc-do-csdl.py      # ghi hinh/3-0-luoc-do-csdl.png (cần Graphviz)

Bảng chia theo nhóm nghiệp vụ; quan hệ vẽ theo khóa ngoại thật. Khóa ngoại tới
`users` chỉ ghi lại người tạo, người sửa nên không vẽ, trừ các bảng thuộc về tài
khoản (vai trò, phiên đăng nhập, nhân viên, thông báo).
"""
import os
import re
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMA = os.path.join(HERE, '../../../backend/prisma/schema.prisma')
OUT = os.path.join(HERE, 'hinh', '3-0-luoc-do-csdl')

GROUPS = [
    ('Người dùng, phân quyền', ['users', 'roles', 'permissions', 'user_roles', 'role_permissions',
                                'refresh_tokens', 'password_reset_tokens', 'audit_logs', 'notifications']),
    ('Bệnh nhân', ['patients', 'patient_phone_history', 'patient_identifiers', 'patient_merge_logs',
                   'consent_records', 'intake_forms', 'patient_history_links', 'dentist_reviews']),
    ('Lịch hẹn, tiếp nhận', ['appointments', 'appointment_services', 'appointment_links',
                             'appointment_link_reschedule_requests', 'appointment_reschedule_logs',
                             'booking_requests', 'queue_entries', 'waitlist_entries', 'recalls', 'message_logs']),
    ('Lịch làm việc', ['working_schedules', 'time_offs', 'schedule_overrides', 'clinic_closures']),
    ('Khám, điều trị', ['encounters', 'clinical_notes', 'clinical_note_addendums', 'treatments',
                        'treatment_inventory_usages', 'prescriptions', 'prescription_lines',
                        'dental_chart_snapshots', 'encounter_audits', 'visit_templates',
                        'visit_template_applications', 'treatment_plans', 'treatment_plan_items',
                        'treatment_plan_contacts']),
    ('Dịch vụ', ['service_categories', 'services', 'dentist_services', 'media_assets']),
    ('Hóa đơn, thanh toán', ['invoices', 'invoice_items', 'payments', 'invoice_adjustments',
                             'invoice_audits', 'bank_transactions', 'kpi_thresholds']),
    ('Nhân sự, lương, chi phí', ['employees', 'dentist_profiles', 'shift_registrations', 'payroll_config',
                                 'dentist_compensations', 'payroll_periods', 'payroll_line_items',
                                 'payroll_encounter_details', 'payroll_adjustments', 'expense_categories',
                                 'expenses', 'expense_audits']),
    ('Kho vật tư', ['inventory_categories', 'inventory_items', 'stock_movements']),
]
OWNED_BY_USER = {'user_roles', 'refresh_tokens', 'password_reset_tokens', 'notifications', 'employees',
                 'dentist_profiles', 'shift_registrations', 'dentist_compensations', 'time_offs'}


def main():
    s = open(SCHEMA, encoding='utf-8').read()
    models = re.findall(r'^model (\w+) \{(.*?)^\}', s, re.M | re.S)
    table = {m: (re.search(r'@@map\("([^"]+)"\)', body) or [None, m])[1] for m, body in models}
    listed = [t for _, ts in GROUPS for t in ts]
    assert sorted(listed) == sorted(table.values()), set(table.values()) ^ set(listed)
    edges = set()
    for m, body in models:
        for f in re.finditer(r'^\s+\w+\s+(\w+)\??\s+@relation\(', body, re.M):
            if f.group(1) not in table or f.group(1) == m:
                continue
            a, b = table[m], table[f.group(1)]
            if b == 'users' and a not in OWNED_BY_USER:
                continue
            edges.add((a, b))
    group_of = {t: i for i, (_, ts) in enumerate(GROUPS) for t in ts}
    inner = sorted((a, b) for a, b in edges if group_of[a] == group_of[b])
    between = {}
    for a, b in sorted(edges):
        ga, gb = group_of[a], group_of[b]
        if ga != gb:
            between.setdefault(tuple(sorted((ga, gb))), (a, b))
    # Mỗi nhóm vẽ riêng (chỉ quan hệ trong nhóm), rồi ghép thành lưới hai cột cho vừa khổ trang.
    from PIL import Image, ImageDraw, ImageFont
    font = 'Liberation Serif'
    pics = []
    for i, (title, ts) in enumerate(GROUPS):
        lines = ['digraph G {', 'graph [rankdir=LR, nodesep=0.08, ranksep=0.3, pad=0.02];',
                 f'node [shape=box, fontname="{font}", fontsize=14, height=0.26, margin="0.06,0.02", penwidth=0.9];',
                 'edge [arrowhead=none, color="#444444", penwidth=0.9];']
        lines += [f'"{t}";' for t in ts]
        lines += [f'"{a}" -> "{b}";' for a, b in inner if group_of[a] == i]
        lines.append('}')
        r = subprocess.run(['dot', '-Tpng', '-Gdpi=200'], input='\n'.join(lines).encode(), capture_output=True, check=True)
        open(OUT + '.tmp.png', 'wb').write(r.stdout)
        pics.append((f'{title} ({len(ts)} bảng)', Image.open(OUT + '.tmp.png').convert('RGB')))
    os.remove(OUT + '.tmp.png')
    ttf = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf', 44)
    pad, head, gap = 22, 64, 28
    cols = [[] for _ in range(2)]
    heights = [0, 0]
    for title, im in sorted(pics, key=lambda x: -x[1].height):
        c = heights.index(min(heights))
        cols[c].append((title, im))
        heights[c] += im.height + head + 2 * pad + gap
    widths = [max(max(im.width, ttf.getlength(t)) + 2 * pad for t, im in col) for col in cols]
    W = int(sum(widths) + gap * 3)
    H = int(max(heights) + gap)
    canvas = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(canvas)
    x = gap
    for c, col in enumerate(cols):
        y = gap
        for title, im in col:
            h = im.height + head + 2 * pad
            d.rounded_rectangle([x, y, x + widths[c], y + h], radius=18, outline='black', width=3)
            d.text((x + pad, y + 12), title, font=ttf, fill='black')
            canvas.paste(im, (int(x + (widths[c] - im.width) / 2), y + head + pad))
            y += h + gap
        x += widths[c] + gap
    canvas.save(OUT + '.png')
    print(len(table), 'bảng,', len(edges), 'quan hệ,', len(inner), 'trong nhóm,', len(between), 'cặp nhóm')


if __name__ == '__main__':
    main()
