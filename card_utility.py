"""Daily TBM email & Excel report script for UTILITY (runs 7 days/week incl. weekends)."""

from plant_card_report import run_plant_report


if __name__ == "__main__":
    run_plant_report("UTILITY")
