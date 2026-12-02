#!/usr/bin/env python3
"""Import only public numeric results from completed, audited evaluator runs."""
import argparse, copy, csv, hashlib, json, math
from datetime import datetime, timezone
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = {'idiom': 'idiom', 'textual': 'textual_image', 'entity': 'entity', 'scientific': 'scientific'}
FIELDS = {'reasoning': 'reasoning', 'quality': 'image_quality', 'text': 'text_rendering', 'details': 'other_details'}

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def convert(summary_path, audit_path, template, categories, evaluator_id, label):
    summary, audit = read(summary_path), read(audit_path)
    assert summary['complete'] and audit['complete']
    assert summary['judge'] == label
    assert summary['combinations'] == audit['combinations'] == 128
    assert summary['valid_images'] == audit['valid_images'] == 28756
    assert not audit['missing'] and not audit['invalid'] and not audit.get('duplicates', 0)
    scores = {(v['model'], v['mode'], v['category']): v for v in summary['scores']}
    assert len(scores) == len(summary['scores']) == 128
    expected = {(m['id'], mode, cat) for m in template for mode in ['prompt', 'pipeline'] for cat in CATEGORIES.values()}
    assert set(scores) == expected
    models = []
    for base in template:
        model = {k: base[k] for k in ['id', 'name', 'group']}
        for mode, source_mode in [('original', 'prompt'), ('pipeline', 'pipeline')]:
            values = {}
            for category in categories:
                entry = scores[base['id'], source_mode, CATEGORIES[category['id']]]
                assert entry['images'] == entry['valid'] > 0
                parts = {metric['id']: entry[FIELDS[metric['id']]] * 100 for metric in category['metrics']}
                assert all(math.isfinite(v) and 0 <= v <= 100 for v in parts.values())
                total = entry['weighted_total'] * 100
                assert math.isclose(sum(parts[m['id']] * m['weight'] for m in category['metrics']), total, abs_tol=1e-9)
                values[category['id']] = dict(**parts, total=total, samples=entry['images'])
            values['overall'] = sum(v['total'] for v in values.values()) / len(categories)
            model[mode] = values
        models.append(model)
    protocol = {'thinking': summary['thinking'], 'complete': True, 'evaluatedImages': summary['valid_images'],
                'combinations': 128, 'descriptionStep': True,
                'sourceSummarySha256': digest(summary_path), 'completionAuditSha256': digest(audit_path),
                'evaluatedAt': datetime.fromtimestamp(summary['created_at_epoch'], timezone.utc).isoformat()}
    if evaluator_id == 'qwen3.5-35b-a3b':
        assert summary['thinking'] is False and summary['temperature'] == 0
        protocol['temperatureCounts'] = {'0': 28756}
        note = 'Audited reevaluation of the same 16 generation models and both prompt settings (28,756 images). Thinking is disabled and temperature is 0. The original image-description and prompt-specific question–criterion scoring workflow and category weights are retained.'
    else:
        assert summary['thinking'] is True
        assert summary['temperature_counts'] == {'0': 28744, '0.6': 11, '0.8': 1}
        protocol['temperatureCounts'] = summary['temperature_counts']
        records = summary['temperature_exception']['records']
        assert len(records) == 12
        protocol['temperatureExceptions'] = [dict(model=r['task']['model'],
            setting='original' if r['task']['mode'] == 'prompt' else 'pipeline',
            category=next(k for k,v in CATEGORIES.items() if v == r['task']['category']),
            imageId=r['task']['id'], temperature=r['temperature'],
            **({'seed': r['seed'], 'completePriorRepliesReused': True} if 'seed' in r else {})) for r in records]
        note = 'Audited reevaluation of the same 16 generation models and both prompt settings (28,756 images), with Thinking enabled. Temperature is 0 for 28,744 images; 11 residual images use 0.6 and one uses 0.8. Original-prompt FLUX.1-schnell / Textual Image Design / 0195.png reuses a complete four-step evaluation at temperature 0.6 and seed 1234. Completed replies were also reused for pipeline Show-o / 0074.png at temperature 0. Output limits were increased for some retries; all included replies completed normally. Every image retains the image-description and prompt-specific scoring workflow, with unchanged category weights.'
    return dict(id=evaluator_id, label=label, description=f'{label} · Thinking {"enabled" if summary["thinking"] else "disabled"} · 28,756 evaluated images',
                sourceLabel='Audited 16-model reevaluation', methodNote=note, protocol=protocol, models=models)

def export_csv(data):
    import io
    stream = io.StringIO(newline='')
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(['evaluator','model','group','prompt_type','category','reasoning','text_rendering','other_details','image_quality','weighted_total','delta_weighted_total','evaluated_images'])
    def number(v):
        return '' if v is None else f'{v:.8f}'.rstrip('0').rstrip('.')
    for evaluator in data['evaluators']:
        for model in evaluator['models']:
            for mode in ['original','pipeline']:
                for cat in data['categories']:
                    value = model[mode][cat['id']]
                    writer.writerow([evaluator['label'], model['name'], model['group'], mode, cat['id'],
                        number(value['reasoning']), number(value.get('text')), number(value.get('details')),
                        number(value['quality']), number(value['total']),
                        number(value['total']-model['original'][cat['id']]['total']) if mode=='pipeline' else '', value['samples']])
    return stream.getvalue()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for prefix in ['qwen35','qwen3vl']:
        parser.add_argument('--'+prefix+'-summary', type=Path, required=True)
        parser.add_argument('--'+prefix+'-audit', type=Path, required=True)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    current = read(ROOT/'data/scores.json')
    original = next(e for e in current['evaluators'] if e['id']=='gemini-2.5-pro')
    preserved = copy.deepcopy(original)
    imported = [convert(args.qwen35_summary, args.qwen35_audit, original['models'], current['categories'], 'qwen3.5-35b-a3b','Qwen3.5-35B-A3B'),
                convert(args.qwen3vl_summary, args.qwen3vl_audit, original['models'], current['categories'], 'qwen3-vl-32b-thinking','Qwen3-VL-32B-Thinking')]
    expected = dict(current, updated='2026-12-02', evaluators=[original]+imported)
    assert expected['evaluators'][0] == preserved
    csv_text = export_csv(expected)
    if args.check:
        assert current == expected, 'Published evaluator data differs from audited summaries'
        with (ROOT/'data/scores.csv').open(newline='') as handle: actual = list(csv.reader(handle))
        import io
        assert actual == list(csv.reader(io.StringIO(csv_text))), 'CSV differs from audited evaluator data'
        print('PASS: both imported evaluators match all audited source components, totals, and sample counts; CSV export matches.')
    else:
        (ROOT/'data/scores.json').write_text(json.dumps(expected, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
        with (ROOT/'data/scores.csv').open('w', newline='', encoding='utf-8') as handle: handle.write(csv_text)
        print('Imported 2 complete evaluators, 256 category-setting results; retained the original Gemini evaluator.')
if __name__ == '__main__': main()
