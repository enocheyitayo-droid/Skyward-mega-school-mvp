"""Read-only audit of Schoolcube CSV exports. No portal writes or source edits."""
import csv
import hashlib
import io
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

source = Path(sys.argv[1]).resolve()
destination = Path(sys.argv[2]).resolve()
destination.mkdir(parents=True, exist_ok=True)


def normal_name(value):
    return re.sub(r"[^\w]", "", value.casefold(), flags=re.UNICODE)


def number(value):
    if not value.strip():
        return None
    try:
        return float(value)
    except ValueError:
        return None


def variant(filename):
    if filename.startswith("1st "):
        return "1st prefix (term unconfirmed)"
    if filename.startswith("2nd "):
        return "2nd prefix (term unconfirmed)"
    return "No prefix (term unconfirmed)"


files = []
records = []
issues = []
component_stats = defaultdict(list)
file_hashes = defaultdict(list)
header_hashes = Counter()

for path in sorted(source.glob("*.csv"), key=lambda path: path.name):
    raw = path.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    file_hashes[sha].append(path.name)
    try:
        text = raw.decode("utf-8-sig")
        encoding = "utf-8-sig"
    except UnicodeDecodeError:
        text = raw.decode("cp1252")
        encoding = "cp1252"
    table = list(csv.reader(io.StringIO(text), strict=True))
    header = table[0]
    header_hashes[hashlib.sha256(json.dumps(header).encode()).hexdigest()] += 1
    subject_starts = [(index, label[:-4].strip()) for index, label in enumerate(header) if label.endswith(" CA1")]
    unnamed_starts = [index for index, label in enumerate(header) if label == "CA1"]
    rows = [row for row in table[1:] if any(cell.strip() for cell in row)]
    info = {"file": path.name, "path": str(path), "sha256": sha, "encoding": encoding, "group": variant(path.name), "rows": len(rows), "columns": len(header), "classes": dict(Counter(row[2].strip() for row in rows)), "headers": header, "named_subjects": [name for _, name in subject_starts], "unnamed_subject_groups": len(unnamed_starts), "rows_with_entered_scores": 0, "rows_without_entered_scores": 0, "subject_results_entered": 0, "subject_groups_blank_with_zero_sum": 0}
    for rownum, row in enumerate(rows, 2):
        if len(row) != len(header):
            issues.append({"kind": "row_width", "file": path.name, "row": rownum, "expected": len(header), "actual": len(row)})
            continue
        subjects = []
        entered = 0
        for index, subject in subject_starts + [(index, None) for index in unnamed_starts]:
            values = row[index:index + 7]
            fields = dict(zip(["ca1", "ca2", "ca3", "exam", "sum", "cumulative", "position"], values))
            any_entered = any(value.strip() for value in values[:4])
            if any_entered:
                entered += 1
                for field in ["ca1", "ca2", "ca3", "exam"]:
                    val = number(fields[field])
                    if val is not None:
                        component_stats[field].append(val)
                    elif fields[field].strip():
                        issues.append({"kind": "non_numeric_component", "file": path.name, "row": rownum, "subject": subject, "field": field, "value": fields[field]})
                numeric_components = [number(value) for value in values[:4]]
                if all(num is not None for num, value in zip(numeric_components, values[:4]) if value.strip()):
                    actual = sum(num for num in numeric_components if num is not None)
                    reported = number(fields["sum"])
                    if reported is not None and abs(actual - reported) > 0.011:
                        issues.append({"kind": "subject_sum_mismatch", "file": path.name, "row": rownum, "subject": subject, "components_sum": actual, "reported_sum": reported})
                if subject is None:
                    issues.append({"kind": "unnamed_subject_scores", "file": path.name, "row": rownum, "source_column": index + 1})
            elif number(fields["sum"]) == 0:
                info["subject_groups_blank_with_zero_sum"] += 1
            subjects.append({"subject": subject, "source_column": index + 1, "has_entered_components": any_entered, **fields})
        tail = dict(zip(header[-3:], row[-3:]))
        reported_overall = number(tail.get("Overall Sum", ""))
        calculated_overall = sum(number(subject["sum"]) or 0 for subject in subjects)
        if reported_overall is not None and abs(calculated_overall - reported_overall) > 0.011:
            issues.append({"kind": "overall_sum_mismatch", "file": path.name, "row": rownum, "subject_totals_sum": calculated_overall, "reported_overall": reported_overall})
        record = {"file": path.name, "row": rownum, "group": info["group"], "legacy_row_id": row[0], "name": row[1].strip(), "name_key": normal_name(row[1]), "class": row[2].strip(), "subjects": subjects, "entered_subjects": entered, "source_overall": tail, "raw_values": row}
        records.append(record)
        info["rows_with_entered_scores" if entered else "rows_without_entered_scores"] += 1
        info["subject_results_entered"] += entered
    files.append(info)

by_legacy_id = defaultdict(list)
by_candidate = defaultdict(list)
by_name = defaultdict(list)
by_group_class = defaultdict(list)
for row in records:
    by_legacy_id[row["legacy_row_id"]].append(row)
    by_candidate[(row["name_key"], row["class"])].append(row)
    by_name[row["name_key"]].append(row)
    by_group_class[(row["group"], row["class"])].append(row)

identity_conflicts = []
candidates = []
for key, rows in sorted(by_candidate.items()):
    names = sorted({row["name"] for row in rows})
    name_keys = {row["name_key"] for row in rows}
    classes = sorted({row["class"] for row in rows})
    groups = [row["group"] for row in rows]
    safe = len(name_keys) == 1 and len(classes) == 1 and len(groups) == len(set(groups))
    if not safe:
        identity_conflicts.append({"name_class_key": key, "names": names, "classes": classes, "occurrences": [{"file": row["file"], "row": row["row"], "group": row["group"]} for row in rows]})
    candidates.append({"review_candidate_id": hashlib.sha256(json.dumps(key).encode()).hexdigest()[:20], "matching_basis": "Normalised name plus historical class only; requires school verification", "legacy_row_ids": [row["legacy_row_id"] for row in rows], "name_variants": names, "classes": classes, "group_count": len(set(groups)), "record_count": len(rows), "candidate_consistent": safe, "admission_number": None, "session": None, "term_mapping_confirmed": False, "references": [{"file": row["file"], "row": row["row"]} for row in rows]})

same_name_different_ids = [{"name_key": name, "names": sorted({row["name"] for row in rows}), "legacy_row_ids": sorted({row["legacy_row_id"] for row in rows}), "classes": sorted({row["class"] for row in rows})} for name, rows in by_name.items() if len({row["legacy_row_id"] for row in rows}) > 1]
class_summary = [{"class": klass, "pupil_candidates": len({row["name_key"] for row in records if row["class"] == klass}), "legacy_ids": len({row["legacy_row_id"] for row in records if row["class"] == klass}), "records_by_group": {group: len(rows) for (group, name), rows in by_group_class.items() if name == klass}, "with_entered_scores_by_group": {group: sum(row["entered_subjects"] > 0 for row in rows) for (group, name), rows in by_group_class.items() if name == klass}} for klass in sorted({row["class"] for row in records})]
duplicate_file_groups = [names for names in file_hashes.values() if len(names) > 1]
summary = {
    "source_directory": str(source), "status": "review_only_not_imported", "session": None,
    "session_note": "Owner says previous year; 2025/2026 is a possibility, not confirmed.",
    "term_mapping": {"1st prefix": "Unconfirmed, likely first term", "2nd prefix": "Unconfirmed, likely second term", "No prefix": "Unconfirmed, possibly third term"},
    "file_count": len(files), "record_count": len(records), "file_groups": dict(Counter(file["group"] for file in files)),
    "class_count": len(class_summary), "legacy_id_count": len(by_legacy_id), "normalised_name_count": len(by_name),
    "pupil_candidate_count": len(candidates), "legacy_id_note": "IDs change between exports; do not use them as pupil or admission identifiers.",
    "overall_comparison_note": "A mismatch with current subject sums is a review item, not proof of an error: cumulative-total rules are not confirmed.",
    "consistent_identity_candidates": sum(candidate["candidate_consistent"] for candidate in candidates),
    "candidate_group_coverage": dict(Counter(candidate["group_count"] for candidate in candidates)),
    "identity_conflict_count": len(identity_conflicts), "same_name_different_ids_count": len(same_name_different_ids),
    "duplicate_file_groups": duplicate_file_groups, "header_formats": dict(header_hashes),
    "rows_with_entered_scores": sum(file["rows_with_entered_scores"] for file in files),
    "rows_without_entered_scores": sum(file["rows_without_entered_scores"] for file in files),
    "subject_results_with_entered_components": sum(file["subject_results_entered"] for file in files),
    "blank_subject_groups_with_zero_sum": sum(file["subject_groups_blank_with_zero_sum"] for file in files),
    "component_observed_ranges": {field: {"min": min(values), "max": max(values), "count": len(values)} for field, values in component_stats.items() if values},
    "issue_counts": dict(Counter(issue["kind"] for issue in issues)), "classes": class_summary,
    "absent_fields": ["Confirmed academic session", "Confirmed term labels inside CSV", "Admission numbers", "Dates of birth", "Guardian contacts and verified relationships", "Staff accounts and assignments", "Passwords", "Fee balances and payment records"],
}

for filename, payload in [("summary.json", summary), ("source-manifest.json", files), ("historical-results-staging.json", records), ("pupil-identity-candidates.json", candidates), ("review-issues.json", {"data_issues": issues, "identity_conflicts": identity_conflicts, "same_name_different_ids": same_name_different_ids})]:
    (destination / filename).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

report = ["# Teamville historical results review", "", "Private local review. No portal records, accounts or passwords have been imported.", "", f"Reviewed {len(files)} CSV files containing {len(records)} pupil-result rows across {len(class_summary)} source class labels.", f"Found {len(candidates)} provisional name/class pupil groups, each requiring school verification. The {len(by_legacy_id)} legacy row IDs change between exports and must not be used as pupil identifiers or admission numbers.", "", "## What needs confirmation", "", "- The academic session is absent from the CSVs. The owner describes these as previous-year records; 2025/2026 is an unconfirmed possibility.", "- Filenames suggest first, second and possibly third terms. Do not assign term labels until confirmed.", "- Keep original class labels as historical placements. Do not promote pupils or collapse separate groups automatically.", "- Treat blank assessment components as missing, even where the old export gives a zero total or a position.", "- Retain reported scores, cumulative values and positions separately. Do not recalculate or replace historical grades until grading and cumulative rules are confirmed.", "- Some real marks sit under unnamed subject columns. Their subject names must be confirmed before using them on a report card.", "- Overall sums may use cumulative rules. Differences from a simple current-term sum are review flags, not automatically corrected errors.", "", "## Classes", "", "| Source class | Provisional pupil groups | Records by file group |", "|---|---:|---|"]
for row in class_summary:
    report.append(f"| {row['class']} | {row['pupil_candidates']} | " + "; ".join(f"{group}: {count}" for group, count in row["records_by_group"].items()) + " |")
report += ["", "## Checks", "", f"- Consistent ID/name/class candidates: {summary['consistent_identity_candidates']}. These are matching candidates, not verified pupils.", f"- Legacy-ID conflicts: {summary['identity_conflict_count']}.", f"- Same normalised name with multiple legacy IDs: {summary['same_name_different_ids_count']}.", f"- Rows with entered assessment components: {summary['rows_with_entered_scores']}.", f"- Rows without entered assessment components: {summary['rows_without_entered_scores']}.", f"- Blank subject groups with exported zero totals: {summary['blank_subject_groups_with_zero_sum']}.", f"- Data issue counts: {json.dumps(summary['issue_counts'])}.", "", "## Not recovered by these exports", "", *[f"- {item}" for item in summary["absent_fields"]], "", "## Proposed import sequence", "", "1. Confirm session, filename-to-term mapping and class labels with the school.", "2. Resolve identity conflicts and compare the candidates with the current pupil register/admission list.", "3. Prepare a preview retaining original file hashes and source row references. Assign internal IDs without pretending legacy row IDs are admissions.", "4. Obtain administrator approval of the preview before a transactional import into a private historical-results module.", "5. Verify counts and representative reports. Link parent accounts only after guardian verification.", "", "## Source files", "", "All inputs remain unchanged in the supplied Desktop folder. File hashes, column labels and row counts are recorded in source-manifest.json.", ""]
for info in files:
    report.append(f"- [{info['file']}]({Path(info['path']).as_posix().replace(' ', '%20')}) — {info['rows']} rows, {', '.join(info['classes'])}.")
(destination / "migration-review.md").write_text("\n".join(report) + "\n", encoding="utf-8")

print(json.dumps(summary, ensure_ascii=False, indent=2))
