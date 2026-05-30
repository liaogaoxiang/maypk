import csv
import json
from collections import defaultdict
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
import sys
import os

try:
    from openpyxl import load_workbook
except ImportError as exc:
    raise SystemExit("openpyxl is required. Use the bundled Codex Python runtime shown in README.md.") from exc


CSV_PATH = Path(sys.argv[1] if len(sys.argv) > 1 else os.getenv("PK_CSV_PATH", "input/0530.csv"))
GROUPING_PATH = Path(sys.argv[2] if len(sys.argv) > 2 else os.getenv("PK_GROUPING_PATH", "input/工作簿14.xlsx"))
OUTPUT_PATH = Path("data/report-data.js")

CSV_HEADERS = [
    "活动ID", "邀请人ID", "被邀请人ID", "邀请时间", "是否激励", "是否违规", "订单编号", "支付时间", "支付月份", "是否退款", "退款时间", "业绩归属人姓名", "业绩归属人人才类型", "业绩归属人部门_手工", "业绩归属人部门_系统", "年级_来自人员架构表", "中心_来自人员架构表", "经理_来自人员架构表", "大组长_来自人员架构表", "小组长_来自人员架构表", "课程一级部门名称", "课程二级部门名称", "课程三级部门名称", "课程一级科目名称", "课程二级科目名称", "课程三级科目名称", "课程类别名称", "年级", "科目", "学年", "学季", "学年学季", "主讲老师", "班级业务编号", "班级名称", "辅导班业务编码", "辅导老师", "原始订单编号", "原始支付时间", "最新订单编号", "最新用户编号", "绑定人ID", "绑定人姓名", "绑定人角色", "绑定人部门全路径", "跟进人ID", "跟进人姓名", "跟进人角色", "跟进人部门全路径", "绑定类型", "绑定类型名称", "模板ID", "海报URL", "风险因子", "用户意向", "标记", "业绩归属人部门_系统_用于净收完成度", "业绩归属人部门_手工_用于收款完成度", "绑定人部门", "收款金额", "退款金额", "净收金额"
]


def empty_stat():
    return {"orders": 0, "gross": 0.0, "refund": 0.0, "net": 0.0}


def add_stat(stat, gross, refund, net):
    stat["orders"] += 1
    stat["gross"] += gross
    stat["refund"] += refund
    stat["net"] += net


def clean_name(value, fallback="未归属"):
    text = str(value or "").strip()
    if not text or text in {"null", "-"}:
        return fallback
    return text


def amount(value):
    text = str(value or "").strip().replace(",", "")
    if not text or text == "null":
        return 0.0
    try:
        return float(text)
    except ValueError:
        return 0.0


def round_stat(stat):
    return {
        "orders": int(stat["orders"]),
        "gross": round(stat["gross"], 2),
        "refund": round(stat["refund"], 2),
        "net": round(stat["net"], 2),
        "refundRate": round(stat["refund"] / stat["gross"], 4) if stat["gross"] else 0,
        "avgNet": round(stat["net"] / stat["orders"], 2) if stat["orders"] else 0,
    }


def normalize_csv_row(row):
    if len(row) == len(CSV_HEADERS):
        return row
    if len(row) > len(CSV_HEADERS):
        return row[:54] + [",".join(row[54 : len(row) - 7])] + row[len(row) - 7 :]
    return row + [""] * (len(CSV_HEADERS) - len(row))


def parse_csv_stats():
    group_stats = defaultdict(empty_stat)
    group_meta = defaultdict(lambda: {"n2": Counter(), "manager": Counter()})
    daily_stats = defaultdict(empty_stat)
    subject_stats = defaultdict(empty_stat)
    total = empty_stat()
    months = set()
    repaired_rows = 0
    unassigned_rows = 0
    refunded_orders = 0
    incentive_orders = 0

    with CSV_PATH.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.reader(handle)
        header = next(reader)
        if header[: len(CSV_HEADERS)] != CSV_HEADERS[: len(header)]:
            raise SystemExit("CSV header does not match the expected 0530 export shape.")

        for raw in reader:
            if len(raw) == 1 and not raw[0]:
                continue
            if len(raw) != len(CSV_HEADERS):
                repaired_rows += 1
            row = dict(zip(CSV_HEADERS, normalize_csv_row(raw)))
            gross = amount(row["收款金额"])
            refund = amount(row["退款金额"])
            net = amount(row["净收金额"])
            group = clean_name(row["小组长_来自人员架构表"])
            day = str(row["支付时间"] or "")[:10]
            subject = clean_name(row["科目"] or row["课程一级科目名称"], "未知科目")

            add_stat(total, gross, refund, net)
            add_stat(group_stats[group], gross, refund, net)
            group_meta[group]["n2"][clean_name(row["大组长_来自人员架构表"], "未知N2")] += 1
            group_meta[group]["manager"][clean_name(row["经理_来自人员架构表"], "未知管理者")] += 1
            add_stat(subject_stats[subject], gross, refund, net)
            if day:
                add_stat(daily_stats[day], gross, refund, net)
            if row["支付月份"]:
                months.add(row["支付月份"])
            if group == "未归属":
                unassigned_rows += 1
            if row["是否退款"] == "1":
                refunded_orders += 1
            if row["是否激励"] == "是":
                incentive_orders += 1

    return {
        "groupStats": group_stats,
        "groupMeta": group_meta,
        "dailyStats": daily_stats,
        "subjectStats": subject_stats,
        "total": total,
        "months": months,
        "repairedRows": repaired_rows,
        "unassignedRows": unassigned_rows,
        "refundedOrders": refunded_orders,
        "incentiveOrders": incentive_orders,
    }


def parse_arenas(group_stats, group_meta):
    wb = load_workbook(GROUPING_PATH, data_only=True)
    ws = wb.active
    headers = [cell.value for cell in ws[1]]
    arenas = []
    arena_index = 0
    members_seen = set()
    missing_members = set()

    for source_row, values in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        data = dict(zip(headers, values))
        if not data.get("组号"):
            continue

        members = []
        for index in (1, 2, 3):
            name = data.get(f"成员{index}_小组长")
            if not name:
                continue
            name = clean_name(name)
            role = clean_name(data.get(f"成员{index}_角色"), "参赛方")
            stats = round_stat(group_stats[name])
            meta = group_meta[name]
            n2_manager = meta["n2"].most_common(1)[0][0] if meta["n2"] else clean_name(data.get("n2"), "未知N2")
            manager = meta["manager"].most_common(1)[0][0] if meta["manager"] else n2_manager
            battle_power = round(stats["net"] / 10000, 1)
            members.append({
                "slot": index,
                "role": role,
                "name": name,
                "businessLine": clean_name(data.get(f"成员{index}_业务线"), "未知业务线"),
                "n2Manager": n2_manager,
                "manager": manager,
                "span": data.get(f"成员{index}_管理幅度") or 0,
                "teamSize": data.get(f"成员{index}_团队人数") or 0,
                "battlePower": battle_power,
                **stats,
            })
            members_seen.add(name)
            if stats["orders"] == 0:
                missing_members.add(name)

        if not members:
            continue
        arena_index += 1

        sorted_members = sorted(members, key=lambda item: (item["net"], item["orders"]), reverse=True)
        winner = sorted_members[0]
        runner_up = sorted_members[1] if len(sorted_members) > 1 else None
        margin = winner["net"] - (runner_up["net"] if runner_up else 0)
        defender = next((item for item in members if item["role"] == "守擂方"), members[0])
        challengers = [item for item in members if item["name"] != defender["name"]]
        challenger_stat = {
            "role": "攻擂阵营",
            "name": " / ".join(item["name"] for item in challengers) if challengers else "暂无攻擂方",
            "n2Manager": " / ".join(dict.fromkeys(item["n2Manager"] for item in challengers)) if challengers else "未知N2",
            "orders": sum(item["orders"] for item in challengers),
            "gross": round(sum(item["gross"] for item in challengers), 2),
            "refund": round(sum(item["refund"] for item in challengers), 2),
            "net": round(sum(item["net"] for item in challengers), 2),
        }
        challenger_stat["battlePower"] = round(challenger_stat["net"] / 10000, 1)
        defender_won = winner["name"] == defender["name"]

        arenas.append({
            "id": f"A{arena_index:03d}",
            "sourceRow": source_row,
            "module": clean_name(data.get("模块"), "未知模块"),
            "commander": clean_name(data.get("n2"), "未知N2"),
            "groupNo": int(data["组号"]),
            "pkType": clean_name(data.get("PK类型"), f"{len(members)}人PK"),
            "matchName": clean_name(data.get("PK名单"), "未命名擂台"),
            "members": members,
            "winner": winner,
            "runnerUp": runner_up,
            "totalNet": round(sum(item["net"] for item in members), 2),
            "totalOrders": sum(item["orders"] for item in members),
            "margin": round(margin, 2),
            "defender": defender,
            "challengerSide": challenger_stat,
            "defenderWon": defender_won,
            "resultLabel": "守擂成功" if defender_won else "攻擂成功",
            "intensity": round(sum(item["net"] for item in members) / 10000, 1),
        })

    return arenas, members_seen, missing_members


def rank_items(items, key, limit):
    return sorted(items, key=key, reverse=True)[:limit]


def build_report():
    csv_data = parse_csv_stats()
    arenas, members_seen, missing_members = parse_arenas(csv_data["groupStats"], csv_data["groupMeta"])

    member_rank = []
    for name in members_seen:
        stats = round_stat(csv_data["groupStats"][name])
        member_rank.append({"name": name, "battlePower": round(stats["net"] / 10000, 1), **stats})
    member_rank.sort(key=lambda item: (item["net"], item["orders"]), reverse=True)

    module_map = defaultdict(lambda: {"arenas": 0, "defenderWins": 0, "challengerWins": 0, "net": 0.0, "orders": 0})
    commander_map = defaultdict(lambda: {"arenas": 0, "wins": 0, "net": 0.0, "orders": 0})
    for arena in arenas:
        module = module_map[arena["module"]]
        module["arenas"] += 1
        module["net"] += arena["totalNet"]
        module["orders"] += arena["totalOrders"]
        if arena["defenderWon"]:
            module["defenderWins"] += 1
        else:
            module["challengerWins"] += 1

        commander = commander_map[arena["commander"]]
        commander["arenas"] += 1
        commander["net"] += arena["totalNet"]
        commander["orders"] += arena["totalOrders"]
        if arena["winner"]["orders"] > 0:
            commander["wins"] += 1

    module_rank = [
        {
            "name": name,
            "arenas": value["arenas"],
            "defenderWins": value["defenderWins"],
            "challengerWins": value["challengerWins"],
            "net": round(value["net"], 2),
            "orders": value["orders"],
        }
        for name, value in module_map.items()
    ]
    module_rank.sort(key=lambda item: item["net"], reverse=True)

    commander_rank = [
        {
            "name": name,
            "arenas": value["arenas"],
            "wins": value["wins"],
            "net": round(value["net"], 2),
            "orders": value["orders"],
        }
        for name, value in commander_map.items()
    ]
    commander_rank.sort(key=lambda item: item["net"], reverse=True)

    daily = []
    cumulative = 0.0
    for date, stat in sorted(csv_data["dailyStats"].items()):
        rounded = round_stat(stat)
        cumulative += rounded["net"]
        daily.append({"date": date, **rounded, "cumulativeNet": round(cumulative, 2)})

    subjects = [
        {"name": name, **round_stat(stat)}
        for name, stat in csv_data["subjectStats"].items()
    ]
    subjects.sort(key=lambda item: item["net"], reverse=True)

    total = round_stat(csv_data["total"])
    defender_wins = sum(1 for arena in arenas if arena["defenderWon"])
    challenger_wins = len(arenas) - defender_wins
    active_arenas = sum(1 for arena in arenas if arena["totalOrders"] > 0)

    report = {
        "meta": {
            "sourceFile": CSV_PATH.name,
            "groupingFile": GROUPING_PATH.name,
            "month": sorted(csv_data["months"])[0] if csv_data["months"] else "未知月份",
            "dateRange": {
                "start": daily[0]["date"] if daily else "",
                "end": daily[-1]["date"] if daily else "",
            },
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "repairedRows": csv_data["repairedRows"],
        },
        "summary": {
            **total,
            "arenas": len(arenas),
            "activeArenas": active_arenas,
            "pkMembers": len(members_seen),
            "matchedMembers": len(members_seen - missing_members),
            "missingMembers": len(missing_members),
            "defenderWins": defender_wins,
            "challengerWins": challenger_wins,
            "unassignedRows": csv_data["unassignedRows"],
            "refundedOrders": csv_data["refundedOrders"],
            "incentiveOrders": csv_data["incentiveOrders"],
            "incentiveRate": round(csv_data["incentiveOrders"] / total["orders"], 4) if total["orders"] else 0,
        },
        "champion": member_rank[0] if member_rank else None,
        "arenas": arenas,
        "topArenas": rank_items(arenas, lambda item: item["totalNet"], 10),
        "closeArenas": sorted([arena for arena in arenas if arena["totalOrders"] > 0], key=lambda item: item["margin"])[:8],
        "memberRank": member_rank[:30],
        "moduleRank": module_rank,
        "commanderRank": commander_rank[:12],
        "daily": daily,
        "subjects": subjects[:8],
        "missingMembers": sorted(missing_members),
    }
    return report


report = build_report()
OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
OUTPUT_PATH.write_text("window.PK_ARENA_DATA = " + json.dumps(report, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
print(f"Wrote {OUTPUT_PATH}")
print(f"{report['summary']['arenas']} arenas, champion {report['champion']['name']}, matched {report['summary']['matchedMembers']}/{report['summary']['pkMembers']}")
