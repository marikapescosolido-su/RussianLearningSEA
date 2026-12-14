#!/usr/bin/env python3
"""Generate the shared curriculum JSON and the formatted Word guide."""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "data" / "curriculum.json"
DOCX_PATH = ROOT / "Russian_Learning_Curriculum_2027.docx"


WEEKS = [
    ("Sound & Script", "Russian alphabet, sound-spelling patterns, and confident decoding", "Build a reliable link between Cyrillic letters and sounds so learners can read unfamiliar words without relying on transliteration.", "Notice Cyrillic in everyday signs, menus, maps, and names."),
    ("Hello, Russia", "greetings, introductions, courtesy, and formal versus informal address", "Use appropriate greetings, introduce yourself, and choose ты or вы according to the relationship and setting.", "Compare greeting rituals and the role of names and patronymics."),
    ("Numbers & Dates", "numbers, age, phone numbers, dates, and calendar language", "Exchange essential number information accurately and understand how dates are said and written in Russian.", "Explore Russian date order, holidays, and birthday customs."),
    ("Learning in Russian", "classroom language, questions, instructions, and learning strategies", "Manage a lesson in simple Russian by asking for repetition, clarification, spelling, and meaning.", "Look at common school and language-learning routines."),
    ("People & Things", "noun gender, plurals, adjectives, and basic description", "Describe people and objects while making adjectives agree with masculine, feminine, neuter, and plural nouns.", "Observe how descriptions differ across profiles and advertisements."),
    ("Who Does What?", "nominative and accusative cases in simple sentences", "Recognize the doer and the receiver of an action and form basic object phrases with confidence.", "Use short captions and headlines to see case choices in context."),
    ("Family & Friends", "family vocabulary, possessives, relationships, and personal profiles", "Talk about important people, express possession, and ask follow-up questions about relationships.", "Discuss respectful ways to describe family structures."),
    ("Home & Neighborhood", "rooms, furniture, location, and the prepositional case", "Say where people and objects are, describe a home, and understand common location phrases.", "Compare apartments, dachas, and shared living spaces."),
    ("Food & Cafés", "food, ordering, preferences, and the accusative case", "Order a simple meal, state preferences and dietary needs, and respond to common server questions.", "Read a Russian menu and explore café etiquette."),
    ("Shopping & Quantities", "prices, clothing, quantities, and useful genitive patterns", "Ask about price and availability, understand quantities, and complete a basic shopping exchange.", "Compare markets, supermarkets, and payment customs."),
    ("A Typical Day", "present-tense verbs, routines, reflexive verbs, and frequency", "Describe a daily routine in sequence and ask another person about habits and schedules.", "Compare weekday and weekend rhythms."),
    ("Time & Plans", "clock time, scheduling, invitations, and an introduction to aspect", "Arrange a meeting, explain when something begins or ends, and distinguish an activity from its completion.", "Notice punctuality expectations in different social settings."),
    ("Going Places", "verbs of motion on foot and by transport", "Choose basic unidirectional and multidirectional motion verbs and explain where, how, and how often someone travels.", "Use metro maps and station language as authentic context."),
    ("Around Town", "transport, routes, tickets, and travel questions", "Navigate public transport, buy a ticket, and ask practical questions during a journey.", "Explore transport etiquette and common announcements."),
    ("Yesterday", "past tense, completed events, sequence, and personal stories", "Tell a short past-tense story with a clear beginning, sequence, and ending.", "Use memories, photos, and mini-biographies as story prompts."),
    ("Tomorrow", "future forms, intentions, predictions, and goal setting", "Explain future plans and distinguish a general future activity from a completed future result.", "Discuss seasonal plans and common vacation patterns."),
    ("Health & Well-being", "body, symptoms, advice, pharmacy language, and impersonal expressions", "Describe a common health problem, understand basic advice, and ask for help at a pharmacy.", "Compare everyday wellness and pharmacy practices."),
    ("Finding the Way", "directions, landmarks, imperatives, and spatial expressions", "Give and follow step-by-step directions using landmarks and polite commands.", "Explore how Russian city centers and addresses are organized."),
    ("Weather & Seasons", "weather reports, seasons, clothing choices, and comparison", "Understand a short forecast and explain how weather changes plans, clothing, or mood.", "Connect climate vocabulary with regional diversity."),
    ("Free Time", "hobbies, sports, music, and instrumental-case patterns", "Discuss interests, say what someone does or uses, and invite another person to join an activity.", "Discover popular leisure activities and cultural venues."),
    ("Work & Study", "professions, skills, schedules, and formal self-description", "Describe studies or work, explain responsibilities, and present skills in a concise profile.", "Compare workplace and university communication styles."),
    ("Travel Ready", "accommodation, documents, luggage, and travel problem-solving", "Handle check-in, confirm a reservation, and solve common hotel or travel difficulties.", "Review practical norms for guests and travelers."),
    ("Messages & Media", "phone calls, messages, email, news, and reported information", "Write clear everyday messages, manage a basic call, and summarize the main point of a short report.", "Compare tone and conventions across messaging platforms."),
    ("Opinions & Choices", "opinions, reasons, comparisons, agreement, and disagreement", "Express and support an opinion, compare options, and disagree politely.", "Practice discussion norms through films, books, and everyday choices."),
    ("Social Life", "invitations, celebrations, hosting, and polite responses", "Invite, accept, decline, congratulate, and participate in a simple social exchange.", "Explore toasts, gifts, hospitality, and celebration language."),
    ("Real-Life Solutions", "services, repairs, lost items, complaints, and requests", "Explain a practical problem clearly, request a solution, and confirm what will happen next.", "Practice calm, polite language for service encounters."),
    ("Your Russian in Action", "integrated review, interviews, projects, and next-step planning", "Combine reading, listening, speaking, and writing in realistic tasks and identify priorities for continued study.", "Reflect on cultural curiosity, respectful communication, and learner independence."),
]

# Two overlapping topics are folded into neighboring weeks so the 27 calendar
# weeks can include the finals pause while retaining 25 instructional themes.
INSTRUCTIONAL_WEEKS = [week for index, week in enumerate(WEEKS) if index not in (3, 13)]


SLOT_TEMPLATES = [
    ("Core language", "Understand the essential words and sentence patterns for {focus}.", "Create a personal mini-glossary, then sort examples by meaning or use."),
    ("Sound and fluency", "Pronounce high-value phrases for {focus} with clear stress and natural rhythm.", "Shadow a short model three times, record once, and note one improvement."),
    ("Meaning in context", "Recognize the week's language inside short, realistic exchanges about {focus}.", "Match mini-dialogues to situations and underline the clue that confirms each choice."),
    ("Guided speaking", "Build accurate responses about {focus} before speaking more freely.", "Use substitution prompts to make six new sentences, then ask a partner two questions."),
    ("Grammar that helps", "Use the key grammar for {focus} as a communication tool rather than an isolated rule.", "Notice the pattern in examples, state the rule simply, and correct three common errors."),
    ("Listening for clues", "Listen for familiar words, endings, tone, and context related to {focus}.", "Listen twice: first identify the situation, then capture names, numbers, or actions."),
    ("Reading with purpose", "Read a short practical text about {focus} and find information efficiently.", "Preview the layout, scan for the answer, and then reread one difficult sentence closely."),
    ("Conversation lab", "Keep a short conversation about {focus} moving with follow-up questions and repair phrases.", "Complete a two-minute role-play, switch roles, and repeat with one new complication."),
    ("Culture in context", "Connect language for {focus} with cultural expectations without treating any behavior as universal.", "Compare two scenarios and list what you would observe or ask before making assumptions."),
    ("Writing workshop", "Write a clear, audience-appropriate message using the week's language for {focus}.", "Draft 60–90 words, check endings and word order, then revise for clarity."),
    ("Retrieval review", "Recall the week's most useful language for {focus} without looking at notes first.", "Complete a quick memory map, check it against the lesson, and add what was missing."),
    ("Real-world mission", "Use several skills together to complete a realistic task involving {focus}.", "Plan, perform, and self-check the task using a short success checklist."),
    ("Challenge and choice", "Extend confidence with a more open-ended problem connected to {focus}.", "Choose a visual, audio, or written response and include at least five target expressions."),
    ("Reflect and transfer", "Explain what you can now do with {focus} and where the same language will be useful next.", "Give a one-minute recap, rate confidence, and set one specific practice goal."),
]


def lesson_title(slot: int, theme: str, focus: str) -> str:
    labels = [
        "Start here", "Speak clearly", "See it in action", "Build your response",
        "Make the pattern work", "Listen for meaning", "Read to find out",
        "Keep the conversation going", "Language and culture", "Write for a reader",
        "Remember and reuse", "Complete the mission", "Stretch your skills", "Show what you know",
    ]
    anchor = focus.split(",")[0].strip()
    return f"{labels[slot]}: {anchor}" if slot not in (8, 13) else f"{labels[slot]}: {theme}"


def build_data() -> dict:
    start = date(2027, 1, 25)
    end = date(2027, 7, 31)
    weeks = []
    week_start = start
    instructional_index = 0
    week_index = 0
    while week_start <= end:
        week_index += 1
        week_end = min(week_start + timedelta(days=6), end)
        is_finals_pause = week_start in (date(2027, 4, 26), date(2027, 5, 3))

        if is_finals_pause:
            theme = "Finals pause"
            focus = "No scheduled Russian lessons"
            overview = "Regular lessons pause so learners can focus on final examinations and major academic deadlines. Optional contact with Russian should stay light and restorative."
            culture = "If helpful, listen to music or notice familiar words for enjoyment, but do not assign new material."
            lesson_dates = []
            term = "finals"
        else:
            theme, focus, overview, culture = INSTRUCTIONAL_WEEKS[instructional_index]
            instructional_index += 1
            if week_start <= date(2027, 4, 19):
                lesson_dates = [week_start + timedelta(days=1), week_start + timedelta(days=3)]
                term = "spring"
            elif week_start == date(2027, 5, 10):
                # Finals end May 11. The summer rhythm begins the next day.
                lesson_dates = [date(2027, 5, 12), date(2027, 5, 14), date(2027, 5, 16)]
                term = "summer"
            else:
                lesson_dates = [week_start, week_start + timedelta(days=2), week_start + timedelta(days=4)]
                lesson_dates = [day for day in lesson_dates if day <= end]
                term = "summer"

        lessons = []
        slot_order = [0, 7] if term == "spring" else [0, 5, 11]
        for session, (day_cursor, slot) in enumerate(zip(lesson_dates, slot_order), start=1):
            label, explanation_tpl, activity_tpl = SLOT_TEMPLATES[slot]
            lessons.append({
                "id": f"2027-{day_cursor:%m-%d}-{session}",
                "date": day_cursor.isoformat(),
                "session": session,
                "title": lesson_title(slot, theme, focus),
                "focus": label,
                "explanation": explanation_tpl.format(focus=focus),
                "activity": activity_tpl.format(focus=focus),
                "status": "planned",
                "facilitator": "unassigned",
                "notes": "",
            })
        weeks.append({
            "number": week_index,
            "theme": theme,
            "focus": focus,
            "overview": overview,
            "culture": culture,
            "start": week_start.isoformat(),
            "end": week_end.isoformat(),
            "term": term,
            "isFinalsPause": is_finals_pause,
            "lessons": lessons,
        })
        week_start = week_end + timedelta(days=1)
    return {
        "title": "Russian Language for SEA Mission II",
        "subtitle": "Two lessons per week in spring and three per week in summer",
        "language": "English and Russian",
        "timezone": "America/New_York",
        "updated": "2026-12-14",
        "schedule": {
            "spring": "January 25–April 25, 2027: two lessons per week",
            "finals": "April 26–May 11, 2027: no scheduled lessons",
            "summer": "May 12–July 31, 2027: three lessons per week",
            "totalLessons": 62,
        },
        "weeks": weeks,
    }


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=100, bottom=80, end=100) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{margin}"))
        if node is None:
            node = OxmlElement(f"w:{margin}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def add_page_number(paragraph) -> None:
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.add_run("Russian Learning Journey")
    tab = OxmlElement("w:ptab")
    for attribute, value in (("alignment", "right"), ("relativeTo", "margin"), ("leader", "none")):
        tab.set(qn("w:" + attribute), value)
    paragraph.add_run()._r.append(tab)
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    paragraph._p.append(field)


def make_docx(data: dict) -> None:
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.7)
    section.bottom_margin = Inches(0.7)
    section.left_margin = Inches(0.72)
    section.right_margin = Inches(0.72)

    styles = doc.styles
    for style_name in ("Normal", "Title", "Subtitle", "Heading 1", "Heading 2", "Heading 3"):
        style = styles[style_name]
        style.font.name = "Aptos"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Aptos")
        style.font.color.rgb = RGBColor(31, 41, 55)
    styles["Normal"].font.size = Pt(10.5)
    styles["Normal"].paragraph_format.space_after = Pt(5)
    styles["Normal"].paragraph_format.line_spacing = 1.08
    styles["Title"].font.size = Pt(26)
    styles["Title"].font.bold = True
    styles["Title"].font.color.rgb = RGBColor(30, 64, 175)
    styles["Subtitle"].font.size = Pt(13)
    styles["Subtitle"].font.color.rgb = RGBColor(75, 85, 99)
    styles["Heading 1"].font.size = Pt(18)
    styles["Heading 1"].font.bold = True
    styles["Heading 1"].font.color.rgb = RGBColor(30, 64, 175)
    styles["Heading 1"].paragraph_format.keep_with_next = True
    styles["Heading 2"].font.size = Pt(13)
    styles["Heading 2"].font.bold = True
    styles["Heading 2"].font.color.rgb = RGBColor(5, 107, 114)
    styles["Heading 2"].paragraph_format.keep_with_next = True
    for border in styles["Title"].element.xpath("./w:pPr/w:pBdr/w:bottom"):
        border.set(qn("w:val"), "nil")

    title = doc.add_paragraph(style="Title")
    title.add_run("Russian Learning Journey")
    subtitle = doc.add_paragraph(style="Subtitle")
    subtitle.add_run("A 62-lesson curriculum, January 25–July 31, 2027")
    doc.add_paragraph(
        "This guide turns a long study period into a realistic weekly path. Spring uses two lessons per week, followed by a clearly marked finals pause from April 26 through May 11. Summer resumes on May 12 with three lessons per week. The sequence begins with Cyrillic and essential conversation, then develops grammar through real situations before ending with integrated projects and independent learning goals."
    )

    summary = doc.add_table(rows=2, cols=4)
    summary.alignment = WD_TABLE_ALIGNMENT.CENTER
    summary.autofit = False
    widths = [1.25, 1.25, 1.25, 3.05]
    headers = ["25 teaching weeks", "Spring rhythm", "Summer rhythm", "62 lessons total"]
    values = ["Jan 25–Jul 31", "2 lessons per week", "3 lessons per week", "Finals pause: Apr 26–May 11"]
    for col, width in enumerate(widths):
        for row in summary.rows:
            row.cells[col].width = Inches(width)
    for i, text in enumerate(headers):
        cell = summary.cell(0, i)
        cell.text = text
        set_cell_shading(cell, "1E40AF")
        for run in cell.paragraphs[0].runs:
            run.font.color.rgb = RGBColor(255, 255, 255)
            run.font.bold = True
            run.font.size = Pt(9)
    for i, text in enumerate(values):
        cell = summary.cell(1, i)
        cell.text = text
        set_cell_shading(cell, "EFF6FF")
        for run in cell.paragraphs[0].runs:
            run.font.size = Pt(8.5)
    for row in summary.rows:
        for cell in row.cells:
            set_cell_margins(cell)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER

    doc.add_heading("How to use the plan", level=1)
    for heading, body in [
        ("Start each week by noticing", "Use the first lesson to meet new language, hear or read it in context, and clarify the pattern that makes it useful."),
        ("Finish by communicating", "Use the final lesson of the week to speak, write, solve a task, or reflect. Active recall is more important than rereading everything."),
        ("Respect the finals pause", "Do not schedule new lessons from April 26 through May 11. Optional exposure should be brief, enjoyable, and free of assessment."),
        ("Adjust the pace", "A lesson can take 25–45 minutes. Shorten an activity on busy days, but keep a small retrieval step so the learning chain continues."),
        ("Make it personal", "Replace sample names, places, and preferences with real ones. Personal information creates stronger memory cues and more authentic practice."),
        ("Review intelligently", "Return to items marked difficult after one day, one week, and one month. Recreate an answer from memory before checking notes."),
    ]:
        p = doc.add_paragraph(style="List Bullet")
        r = p.add_run(f"{heading}. ")
        r.bold = True
        p.add_run(body)

    doc.add_heading("Curriculum at a glance", level=1)
    overview_table = doc.add_table(rows=1, cols=3)
    overview_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    overview_table.autofit = False
    for i, (label, width) in enumerate((("Week", 0.6), ("Theme and dates", 2.25), ("Communication goal", 4.35))):
        cell = overview_table.rows[0].cells[i]
        cell.text = label
        cell.width = Inches(width)
        set_cell_shading(cell, "0F766E")
        for run in cell.paragraphs[0].runs:
            run.font.color.rgb = RGBColor(255, 255, 255)
            run.font.bold = True
            run.font.size = Pt(9)
    for week in data["weeks"]:
        row = overview_table.add_row().cells
        row[0].text = str(week["number"])
        row[1].text = f'{week["theme"]}\n{date.fromisoformat(week["start"]):%b %d}–{date.fromisoformat(week["end"]):%b %d}'
        row[2].text = week["overview"]
        if week["number"] % 2 == 0:
            for cell in row:
                set_cell_shading(cell, "F0FDFA")
    for row in overview_table.rows:
        for cell in row.cells:
            set_cell_margins(cell)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            for run in cell.paragraphs[0].runs:
                run.font.size = Pt(8.5)

    for week in data["weeks"]:
        doc.add_page_break()
        start_dt = date.fromisoformat(week["start"])
        end_dt = date.fromisoformat(week["end"])
        doc.add_heading(f'Week {week["number"]}: {week["theme"]}', level=1)
        date_p = doc.add_paragraph()
        date_run = date_p.add_run(f"{start_dt:%B %d}–{end_dt:%B %d, %Y}")
        date_run.bold = True
        date_run.font.color.rgb = RGBColor(5, 107, 114)

        p = doc.add_paragraph()
        r = p.add_run("Why this week matters. ")
        r.bold = True
        p.add_run(week["overview"])
        p = doc.add_paragraph()
        r = p.add_run("Language focus. ")
        r.bold = True
        p.add_run(week["focus"].capitalize() + ".")
        p = doc.add_paragraph()
        r = p.add_run("Culture lens. ")
        r.bold = True
        p.add_run(week["culture"])

        if week["isFinalsPause"]:
            pause = doc.add_paragraph()
            run = pause.add_run("No lessons scheduled. ")
            run.bold = True
            run.font.color.rgb = RGBColor(153, 27, 27)
            pause.add_run("The finals pause runs from April 26 through May 11. Resume with three summer lessons during the week of May 10, beginning Wednesday, May 12.")
            continue

        table = doc.add_table(rows=1, cols=3)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = False
        column_defs = (("Day and session", 1.22), ("Topic and explanation", 3.5), ("Suggested activity", 2.5))
        for i, (label, width) in enumerate(column_defs):
            cell = table.rows[0].cells[i]
            cell.text = label
            cell.width = Inches(width)
            set_cell_shading(cell, "1E40AF")
            for run in cell.paragraphs[0].runs:
                run.font.color.rgb = RGBColor(255, 255, 255)
                run.font.bold = True
                run.font.size = Pt(8.5)
        table.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))

        for index, lesson in enumerate(week["lessons"]):
            row = table.add_row().cells
            lesson_date = date.fromisoformat(lesson["date"])
            row[0].text = f"{lesson_date:%A}\n{lesson_date:%b %d}\nLesson {lesson['session']} of {len(week['lessons'])}"
            row[1].text = ""
            topic_p = row[1].paragraphs[0]
            topic_run = topic_p.add_run(lesson["title"])
            topic_run.bold = True
            topic_run.font.color.rgb = RGBColor(30, 64, 175)
            explanation_p = row[1].add_paragraph(lesson["explanation"])
            row[2].text = lesson["activity"]
            if index % 2 == 1:
                for cell in row:
                    set_cell_shading(cell, "F8FAFC")
            for cell in row:
                set_cell_margins(cell)
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
                for paragraph in cell.paragraphs:
                    paragraph.paragraph_format.space_after = Pt(2)
                    for run in paragraph.runs:
                        run.font.size = Pt(8.2)

        doc.add_heading("Weekly check-in", level=2)
        doc.add_paragraph(
            "Without looking at notes, explain the week's main idea, produce three useful expressions, and complete one realistic exchange. Mark each item as comfortable, developing, or revisit. Add one sentence about what made the language easier to remember."
        )

    footer = section.footer.paragraphs[0]
    add_page_number(footer)
    for run in footer.runs:
        run.font.name = "Aptos"
        run.font.size = Pt(8)
        run.font.color.rgb = RGBColor(107, 114, 128)

    doc.core_properties.title = "Russian Learning Journey: January–July 2027"
    doc.core_properties.subject = "Two lessons per day Russian curriculum"
    doc.core_properties.author = "Russian Learning SEA"
    doc.core_properties.keywords = "Russian, curriculum, lesson plan, language learning"
    doc.save(DOCX_PATH)


def main() -> None:
    data = build_data()
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATA_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    make_docx(data)
    lesson_count = sum(len(week["lessons"]) for week in data["weeks"])
    print(f"Wrote {DATA_PATH} with {lesson_count} lessons")
    print(f"Wrote {DOCX_PATH}")


if __name__ == "__main__":
    main()
