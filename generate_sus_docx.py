import os
from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH


def add_title(document: Document, text: str) -> None:
	p = document.add_paragraph()
	run = p.add_run(text)
	run.bold = True
	run.font.size = Pt(20)
	p.alignment = WD_ALIGN_PARAGRAPH.CENTER


def add_subtitle(document: Document, text: str) -> None:
	p = document.add_paragraph()
	run = p.add_run(text)
	run.italic = True
	run.font.size = Pt(11)
	p.alignment = WD_ALIGN_PARAGRAPH.CENTER


def add_heading(document: Document, text: str) -> None:
	p = document.add_paragraph()
	run = p.add_run(text)
	run.bold = True
	run.font.size = Pt(14)


def add_checkbox_line(document: Document, prompt: str, options: list[str]) -> None:
	p = document.add_paragraph()
	run = p.add_run(prompt + " ")
	run.bold = True
	for i, option in enumerate(options):
		opt = document.add_paragraph(style=None)
		opt.paragraph_format.left_indent = Inches(0.25)
		opt_run = opt.add_run(f"☐ {option}")
		opt_run.font.size = Pt(11)


def add_text_input_line(document: Document, prompt: str, underline_len: int = 40) -> None:
	p = document.add_paragraph()
	run = p.add_run(prompt + " ")
	run.bold = True
	p2 = document.add_paragraph()
	p2.paragraph_format.left_indent = Inches(0.25)
	p2.add_run("_" * underline_len)


def add_demographics(document: Document) -> None:
	add_heading(document, "Demographics (optional)")
	# Age
	add_checkbox_line(
		document,
		"Age:",
		[
			"17 or younger",
			"18–24",
			"25–34",
			"35–44",
			"45–54",
			"55–64",
			"65+",
			"Prefer not to say",
		],
	)
	# Gender
	add_checkbox_line(
		document,
		"Gender:",
		[
			"Woman",
			"Man",
			"Non-binary",
			"Prefer to self-describe: __________",
			"Prefer not to say",
		],
	)
	# Education
	add_checkbox_line(
		document,
		"Highest education level:",
		[
			"High school or equivalent",
			"Some college",
			"Bachelor’s",
			"Master’s",
			"Doctorate",
			"Other",
			"Prefer not to say",
		],
	)
	# Role
	add_checkbox_line(
		document,
		"Primary role:",
		[
			"Student",
			"Faculty",
			"Staff/Admin",
			"External client/partner",
			"Other",
		],
	)
	# Experience
	add_checkbox_line(
		document,
		"Experience with similar systems:",
		[
			"None",
			"Beginner",
			"Intermediate",
			"Advanced",
		],
	)
	# Frequency
	add_checkbox_line(
		document,
		"Expected frequency of use:",
		[
			"Daily",
			"Weekly",
			"Monthly",
			"Less than monthly",
			"One-time",
		],
	)
	# Device
	add_checkbox_line(
		document,
		"Primary device used for test:",
		[
			"Laptop/Desktop",
			"Tablet",
			"Phone",
			"Other",
		],
	)
	# OS
	add_checkbox_line(
		document,
		"Operating system:",
		[
			"Windows",
			"macOS",
			"Linux",
			"Android",
			"iOS/iPadOS",
			"Other",
		],
	)
	# Browser
	add_checkbox_line(
		document,
		"Primary browser:",
		[
			"Chrome",
			"Edge",
			"Safari",
			"Firefox",
			"Other",
		],
	)
	# AT
	add_checkbox_line(
		document,
		"Do you use any assistive technologies?",
		[
			"No",
			"Yes (screen reader, magnifier, voice control, etc.)",
		],
	)
	# Language and time
	add_text_input_line(document, "Preferred language:")
	add_text_input_line(document, "Approximate time to complete the test (minutes):", underline_len=10)


def add_consent(document: Document) -> None:
	add_heading(document, "Consent")
	p = document.add_paragraph("I consent to participate in this usability survey.")
	p2 = document.add_paragraph()
	p2.paragraph_format.left_indent = Inches(0.25)
	p2.add_run("☐ Yes    ☐ No")


def add_sus(document: Document) -> None:
	add_heading(document, "System Usability Scale (SUS)")
	document.add_paragraph(
		"Please circle one number per statement. 1 = Strongly disagree, 5 = Strongly agree."
	)

	items = [
		"I think that I would like to use this system frequently.",
		"I found the system unnecessarily complex.",
		"I thought the system was easy to use.",
		"I think that I would need the support of a technical person to be able to use this system.",
		"I found the various functions in this system were well integrated.",
		"I thought there was too much inconsistency in this system.",
		"I would imagine that most people would learn to use this system very quickly.",
		"I found the system very cumbersome to use.",
		"I felt very confident using the system.",
		"I needed to learn a lot of things before I could get going with this system.",
	]

	# Create a table: #, Statement, 1, 2, 3, 4, 5
	rows = len(items) + 1
	cols = 7
	table = document.add_table(rows=rows, cols=cols)
	table.style = "Table Grid"
	# Header
	hdr = table.rows[0].cells
	hdr[0].text = "#"
	hdr[1].text = "Statement"
	hdr[2].text = "1"
	hdr[3].text = "2"
	hdr[4].text = "3"
	hdr[5].text = "4"
	hdr[6].text = "5"

	for i, text in enumerate(items, start=1):
		cells = table.rows[i].cells
		cells[0].text = str(i)
		cells[1].text = text
		for c in range(2, 7):
			cells[c].text = "  "  # leave space to circle/mark


def add_open_ended(document: Document) -> None:
	add_heading(document, "Open-ended (optional)")
	for prompt in [
		"What did you like most about the system?",
		"What was most frustrating or confusing?",
		"Any suggestions for improvement?",
	]:
		p = document.add_paragraph()
		r = p.add_run(prompt)
		r.bold = True
		for _ in range(3):
			document.add_paragraph("\n")


def add_scoring_note(document: Document) -> None:
	add_heading(document, "SUS scoring (for researchers)")
	document.add_paragraph(
		"Odd items (1,3,5,7,9): score = response − 1. Even items (2,4,6,8,10): score = 5 − response. Sum all 10 and multiply by 2.5 → 0–100 SUS score.")


def build_document(output_path: str) -> None:
	document = Document()
	add_title(document, "System Usability Scale (SUS) – Post-Test Survey")
	add_subtitle(document, "Thank you for testing our system. This survey is confidential and takes ~3–5 minutes.")
	document.add_paragraph("")
	add_consent(document)
	document.add_paragraph("")
	add_demographics(document)
	document.add_paragraph("")
	add_sus(document)
	document.add_paragraph("")
	add_open_ended(document)
	document.add_paragraph("")
	add_scoring_note(document)

	os.makedirs(os.path.dirname(output_path), exist_ok=True)
	document.save(output_path)


if __name__ == "__main__":
	# Save under resources/docs/SUS_Survey.docx inside the project
	output = os.path.join("resources", "docs", "SUS_Survey.docx")
	build_document(output)
	print(f"Wrote SUS survey to: {output}")















