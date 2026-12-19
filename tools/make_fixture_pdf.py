"""Make test/fixtures/biol-syllabus.pdf: a made-up syllabus with a real table, to test PDF reading.
usage: ~/miniconda3/bin/python tools/make_fixture_pdf.py"""
import os
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, Spacer, TableStyle
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
out = os.path.join(os.path.dirname(__file__), "..", "test", "fixtures", "biol-syllabus.pdf")
st = getSampleStyleSheet()
doc = SimpleDocTemplate(out, pagesize=letter, title="BIOL 1500 syllabus (made up for testing)")
grading = [["Component", "Weight"], ["Lab reports (4)", "20%"], ["Quizzes (3)", "15%"], ["Midterm exam", "25%"], ["Final exam", "35%"], ["Participation", "5%"]]
sched = [["Week", "Date", "Topic", "Due"],
         ["1", "Jan 26", "Cells and membranes", ""],
         ["2", "Feb 2", "Enzymes", "Quiz 1"],
         ["3", "Feb 9", "Respiration", "Lab report 1"],
         ["5", "Feb 23", "Photosynthesis", "Lab report 2"],
         ["6", "Mar 2", "Review", "Quiz 2"],
         ["7", "Mar 11", "Midterm exam (in class)", ""],
         ["9", "Mar 23", "Genetics", "Lab report 3"],
         ["11", "Apr 6", "Evolution", "Quiz 3"],
         ["13", "Apr 20", "Ecology", "Lab report 4"]]
def tbl(rows):
    t = Table(rows, hAlign="LEFT")
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey), ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey)]))
    return t
doc.build([Paragraph("BIOL 1500: Principles of Biology", st["Title"]), Paragraph("Spring 2027. This syllabus is made up for testing Crunchtime.", st["Normal"]), Spacer(1, 12),
           Paragraph("Grading", st["Heading2"]), tbl(grading), Spacer(1, 12), Paragraph("Schedule", st["Heading2"]), tbl(sched), Spacer(1, 12),
           Paragraph("Final exam: Monday, May 3, 1:00-4:00 PM", st["Normal"])])
print(out)
