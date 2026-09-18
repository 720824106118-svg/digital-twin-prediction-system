"""
predictor.py
------------
Prediction module for the Digital Twin Prediction System.

Provides `predict(features_dict)` which:
  - Uses the loaded scikit-learn model when available.
  - Falls back to a rule-based mock prediction when the model is absent.
  - Always returns a rich dict with label, code, confidence, probabilities,
    recommendation, risk level and key factors.
"""

import logging
import numpy as np

from model_loader import get_model, get_label_encoder

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

# Canonical feature order expected by the model
FEATURE_ORDER = [
    "temperature",
    "vibration",
    "pressure",
    "humidity",
    "rpm",
    "current",
    "voltage",
    "load",
]

# Human-readable class labels (index -> label)
CLASS_LABELS = {
    0: "Normal Operation",
    1: "Warning - Maintenance Recommended",
    2: "Critical - Immediate Action Required",
}

RISK_LEVELS = {0: "low", 1: "medium", 2: "high"}

# Recommendations keyed by prediction code
RECOMMENDATIONS = {
    0: (
        "All sensor readings are within acceptable ranges. "
        "Continue standard monitoring schedule. "
        "Next scheduled maintenance should proceed as planned. "
        "No immediate action required."
    ),
    1: (
        "One or more sensor readings are approaching threshold limits. "
        "Schedule a maintenance inspection within the next 48-72 hours. "
        "Review lubrication levels, check for loose components, and "
        "verify cooling systems are operating correctly. "
        "Increase monitoring frequency to every 15 minutes."
    ),
    2: (
        "CRITICAL: One or more sensor readings have exceeded safe operating limits. "
        "Initiate an immediate controlled shutdown of the affected system. "
        "Alert on-call maintenance personnel and safety officer. "
        "Do NOT restart without a full physical inspection and sign-off. "
        "Document all readings and escalate to engineering management."
    ),
}

# Normal operating ranges (min, max) for each feature
NORMAL_RANGES = {
    "temperature": (15.0, 80.0),
    "vibration":   (0.0,  5.0),
    "pressure":    (1.0,  10.0),
    "humidity":    (20.0, 80.0),
    "rpm":         (500.0, 3500.0),
    "current":     (0.5,  15.0),
    "voltage":     (200.0, 250.0),
    "load":        (0.0,  85.0),
}

# Warning ranges (beyond normal but not yet critical)
WARNING_RANGES = {
    "temperature": (80.0,  100.0),
    "vibration":   (5.0,   8.0),
    "pressure":    (10.0,  13.0),
    "humidity":    (80.0,  90.0),
    "rpm":         (3500.0, 4200.0),
    "current":     (15.0,  20.0),
    "voltage":     (170.0, 200.0),
    "load":        (85.0,  95.0),
}


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _features_to_array(features_dict):
    """Convert the features dict to a DataFrame with expected column names."""
    import pandas as pd
    col_mapping = {
        "temperature": "Temperature_C",
        "vibration": "Vibration_mmps",
        "pressure": "Pressure_bar",
        "humidity": "Humidity_pct",
        "rpm": "RPM",
        "current": "Current_A",
        "voltage": "Voltage_V",
        "load": "Load_pct"
    }
    data = {col_mapping[k]: [float(features_dict[k])] for k in FEATURE_ORDER}
    return pd.DataFrame(data)


def _severity_score(features_dict):
    """
    Compute a 0-1 severity score based on how far each feature is outside
    its normal range.  Used for the mock predictor.
    """
    total_excess = 0.0
    n = len(FEATURE_ORDER)
    for feat in FEATURE_ORDER:
        val = float(features_dict[feat])
        lo, hi = NORMAL_RANGES[feat]
        span = hi - lo
        if span <= 0:
            continue
        if val < lo:
            excess = (lo - val) / span
        elif val > hi:
            excess = (val - hi) / span
        else:
            excess = 0.0
        total_excess += min(excess, 2.0)  # cap per-feature contribution
    return min(total_excess / n, 1.0)


def _key_factors(features_dict):
    """
    Identify the 2-3 most out-of-range sensor readings and return
    human-readable strings describing them.
    """
    excesses = []
    for feat in FEATURE_ORDER:
        val = float(features_dict[feat])
        lo, hi = NORMAL_RANGES[feat]
        span = hi - lo or 1.0
        if val < lo:
            excesses.append((feat, (lo - val) / span, "{} too low ({:.2f})".format(feat, val)))
        elif val > hi:
            excesses.append((feat, (val - hi) / span, "{} too high ({:.2f})".format(feat, val)))

    # Sort by severity descending and take top 3
    excesses.sort(key=lambda x: x[1], reverse=True)
    factors = [msg for _, _, msg in excesses[:3]]

    if not factors:
        factors = ["All readings within normal range"]

    return factors


def _mock_predict(features_dict):
    """
    Rule-based mock prediction used when no model is loaded.
    Returns the same schema as the real predictor.
    """
    score = _severity_score(features_dict)
    factors = _key_factors(features_dict)

    if score < 0.15:
        code = 0
        p0 = round(0.90 + score * 0.5, 4)
        p0 = min(p0, 0.97)
        remaining = 1.0 - p0
        p1 = round(remaining * 0.75, 4)
        p2 = round(1.0 - p0 - p1, 4)
    elif score < 0.45:
        code = 1
        p1 = round(0.60 + score * 0.4, 4)
        p1 = min(p1, 0.85)
        remaining = 1.0 - p1
        p0 = round(remaining * 0.55, 4)
        p2 = round(1.0 - p0 - p1, 4)
    else:
        code = 2
        p2 = round(0.65 + (score - 0.45) * 0.5, 4)
        p2 = min(p2, 0.95)
        remaining = 1.0 - p2
        p0 = round(remaining * 0.30, 4)
        p1 = round(1.0 - p0 - p2, 4)

    # Normalise to ensure exact sum of 1
    total = p0 + p1 + p2
    p0 = round(p0 / total, 4)
    p1 = round(p1 / total, 4)
    p2 = round(1.0 - p0 - p1, 4)

    probs = [p0, p1, p2]
    confidence = round(probs[code] * 100, 2)

    return {
        "prediction": CLASS_LABELS[code],
        "prediction_code": code,
        "confidence": confidence,
        "probabilities": probs,
        "recommendation": RECOMMENDATIONS[code],
        "risk_level": RISK_LEVELS[code],
        "key_factors": factors,
        "model_used": "mock",
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def predict(features_dict):
    """
    Generate a prediction for the given sensor readings.

    Parameters
    ----------
    features_dict : dict
        Must contain keys: temperature, vibration, pressure, humidity,
        rpm, current, voltage, load.  Values must be numeric.

    Returns
    -------
    dict
        Keys: prediction, prediction_code, confidence, probabilities,
              recommendation, risk_level, key_factors, model_used.

    Raises
    ------
    ValueError
        If a required feature key is missing or a value cannot be converted
        to float.
    """
    # Validate inputs
    missing = [k for k in FEATURE_ORDER if k not in features_dict]
    if missing:
        raise ValueError("Missing required feature(s): {}".format(missing))

    try:
        for key in FEATURE_ORDER:
            float(features_dict[key])
    except (TypeError, ValueError) as exc:
        raise ValueError("Non-numeric value in features_dict: {}".format(exc)) from exc

    model = get_model()
    label_encoder = get_label_encoder()

    if model is None:
        logger.info("No model loaded - using mock predictor.")
        return _mock_predict(features_dict)

    try:
        X = _features_to_array(features_dict)

        # Raw prediction
        raw_pred = model.predict(X)[0]

        # Decode label robustly
        if isinstance(raw_pred, (str, np.str_)):
            s = str(raw_pred).lower()
            if "crit" in s:
                code = 2
            elif "warn" in s:
                code = 1
            else:
                code = 0
        else:
            try:
                code = int(raw_pred)
            except Exception:
                code = 0

        # Clamp code to known range
        if code not in CLASS_LABELS:
            logger.warning("Unexpected prediction code %s - defaulting to 0", code)
            code = 0

        # Probabilities / confidence
        if hasattr(model, "predict_proba"):
            proba = model.predict_proba(X)[0]
            probs = [round(float(p), 4) for p in proba]
            # Pad/truncate to 3 elements
            while len(probs) < 3:
                probs.append(0.0)
            probs = probs[:3]
        else:
            probs = [0.0, 0.0, 0.0]
            probs[code] = 1.0

        confidence = round(probs[code] * 100, 2)
        factors = _key_factors(features_dict)

        return {
            "prediction": CLASS_LABELS[code],
            "prediction_code": code,
            "confidence": confidence,
            "probabilities": probs,
            "recommendation": RECOMMENDATIONS[code],
            "risk_level": RISK_LEVELS[code],
            "key_factors": factors,
            "model_used": "trained",
        }

    except Exception as exc:
        logger.error("Model prediction failed: %s - falling back to mock.", exc)
        result = _mock_predict(features_dict)
        result["model_used"] = "mock_fallback"
        return result
