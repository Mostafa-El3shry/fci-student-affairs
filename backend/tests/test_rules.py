from app import rules


def test_levels_follow_credit_bands():
    assert [rules.level_for(c) for c in (0, 35, 36, 71, 72, 107, 108, 144)] == [1, 1, 2, 2, 3, 3, 4, 4]


def test_load_limits():
    assert rules.load_limits(2.5, 60) == {"min": 12, "max": 18, "rule": "STANDARD"}
    assert rules.load_limits(3.2, 60)["max"] == 21
    assert rules.load_limits(1.8, 60)["max"] == 12                      # academic warning
    assert rules.load_limits(2.4, 138)["max"] == 21                     # graduating senior
    assert rules.load_limits(2.4, 138)["min"] == 6                      # only 6 credits left


def test_standing_and_mask():
    assert rules.standing(1.99) == "ACADEMIC_WARNING" and rules.standing(2.0) == "GOOD_STANDING"
    assert rules.mask_id("20260115") == "20****15"
