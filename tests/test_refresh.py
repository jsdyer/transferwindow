"""Small GTFS archives covering merged and single-period timetables."""
from io import BytesIO
from pathlib import Path
import sys
import unittest
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from refresh import calendar


WEEKLY = ("service_id,start_date,end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday\n"
          "fall,20270101,20270103,1,1,1,1,1,1,1\n"
          "winter,20270104,20270105,1,1,1,1,1,1,1\n"
          "other,20260901,20270418,1,1,1,1,1,1,1\n")
DATES = "service_id,date,exception_type\n"
INFO = "feed_start_date,feed_end_date,feed_version\n"


def read_calendar(**files):
    buf = BytesIO()
    with ZipFile(buf, "w") as archive:
        for name, text in files.items():
            archive.writestr(name + ".txt", text)
    with ZipFile(buf) as archive:
        return calendar(archive, {"fall", "winter", "special"})


class CalendarTests(unittest.TestCase):
    def test_merged_periods_without_feed_info(self):
        result = read_calendar(calendar=WEEKLY, calendar_dates=DATES +
                               "fall,20270101,2\nfall,20270103,2\nspecial,20270106,1\n")
        self.assertEqual(result["start"], "2027-01-02")
        self.assertEqual(result["end"], "2027-01-06")
        self.assertEqual(result["version"], "unversioned")
        self.assertEqual(result["calendar"], {
            "2027-01-02": ["fall"], "2027-01-03": [], "2027-01-04": ["winter"],
            "2027-01-05": ["winter"], "2027-01-06": ["special"],
        })

    def test_declared_coverage_takes_priority(self):
        result = read_calendar(calendar=WEEKLY, feed_info=INFO + "20270103,20270104,v1\n")
        self.assertEqual(result["calendar"], {"2027-01-03": ["fall"], "2027-01-04": ["winter"]})
        self.assertEqual(result["version"], "v1")

    def test_dates_only_and_missing_optional_fields(self):
        result = read_calendar(calendar_dates=DATES + "special,20270102,1\n",
                               feed_info="feed_start_date,feed_end_date\n20270101,\n")
        self.assertEqual(result["calendar"], {"2027-01-01": [], "2027-01-02": ["special"]})
        self.assertEqual(result["version"], "unversioned")

    def test_bad_dates_and_exceptions_cannot_replace_a_timetable(self):
        for files in ({"feed_info": INFO + "20270230,20270301,v1\n"},
                      {"feed_info": INFO + "20270105,20270101,v1\n"},
                      {"calendar_dates": DATES + "winter,20270104,3\n"}):
            with self.subTest(files=files), self.assertRaises(ValueError):
                read_calendar(calendar=WEEKLY, **files)

    def test_no_matching_service_is_an_error(self):
        with self.assertRaisesRegex(ValueError, "No matching"):
            read_calendar(calendar_dates=DATES + "other,20270101,1\n")
