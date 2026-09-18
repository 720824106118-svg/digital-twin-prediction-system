"""
dataset_analyzer.py
-------------------
Dataset analyzer for the Digital Twin Prediction System.

Attempts to load `backend/data/dataset.csv` with pandas.
If the file is not found, returns realistic mock statistics for a digital
twin sensor dataset with 8 features and 5000 records.
"""

import os
import logging
import random

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_DATASET_PATH = os.path.join(_BASE_DIR, "data", "dataset.csv")

# ---------------------------------------------------------------------------
# Column metadata used for both real and mock paths
# ---------------------------------------------------------------------------
SENSOR_COLUMNS = [
    "Temperature_C",
    "Vibration_mmps",
    "Pressure_bar",
    "Humidity_pct",
    "RPM",
    "Current_A",
    "Voltage_V",
    "Load_pct",
]
TARGET_COLUMN = "Status"
ALL_COLUMNS = SENSOR_COLUMNS + [TARGET_COLUMN]

# Realistic parameter bounds  (min, max, mean, std, median)
_MOCK_STATS = {
    "Temperature_C":   (18.2,  98.7,  52.4,  14.3,  51.1),
    "Vibration_mmps":  (0.01,   9.87,  3.21,  1.84,   2.98),
    "Pressure_bar":    (0.92,  14.71,  6.43,  2.17,   6.25),
    "Humidity_pct":    (15.3,  94.6,  54.7,  16.2,  55.2),
    "RPM":             (312.0, 4498.0, 2187.3, 712.4, 2210.0),
    "Current_A":       (0.31,  22.84,   8.67,  4.12,   8.41),
    "Voltage_V":       (198.4, 252.3,  225.7,   8.9, 226.1),
    "Load_pct":        (0.4,   99.1,   51.8,  22.3,  52.4),
}

_MOCK_CLASS_DIST = {
    "Normal":   3150,
    "Warning":  1250,
    "Critical":  600,
}

_COLUMN_TYPES = {col: "float64" for col in SENSOR_COLUMNS}
_COLUMN_TYPES[TARGET_COLUMN] = "object"


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _build_numeric_stats(df):
    """Build per-column numeric stats dict from a real DataFrame."""
    stats = {}
    for col in df.select_dtypes(include="number").columns:
        s = df[col]
        stats[col] = {
            "min":    round(float(s.min()), 4),
            "max":    round(float(s.max()), 4),
            "mean":   round(float(s.mean()), 4),
            "std":    round(float(s.std()), 4),
            "median": round(float(s.median()), 4),
        }
    return stats


def _mock_numeric_stats():
    """Return pre-computed numeric stats for the mock dataset."""
    return {
        col: {
            "min":    vals[0],
            "max":    vals[1],
            "mean":   vals[2],
            "std":    vals[3],
            "median": vals[4],
        }
        for col, vals in _MOCK_STATS.items()
    }


def _mock_sample_rows(n=10):
    """Generate `n` realistic sample rows for the mock dataset."""
    random.seed(42)
    rows = []
    statuses = (
        ["Normal"] * 63 + ["Warning"] * 25 + ["Critical"] * 12
    )  # weighted

    for i in range(n):
        status = statuses[i % len(statuses)]
        # Shift readings based on status to be realistic
        t_offset = 0 if status == "Normal" else (15 if status == "Warning" else 30)
        v_offset = 0 if status == "Normal" else (2 if status == "Warning" else 5)

        row = {
            "Temperature_C":  round(random.uniform(30, 65) + t_offset, 2),
            "Vibration_mmps": round(random.uniform(0.5, 4.0) + v_offset, 3),
            "Pressure_bar":   round(random.uniform(3.0, 9.0), 2),
            "Humidity_pct":   round(random.uniform(30, 70), 1),
            "RPM":            round(random.uniform(800, 3200), 0),
            "Current_A":      round(random.uniform(2.0, 14.0), 2),
            "Voltage_V":      round(random.uniform(215, 240), 1),
            "Load_pct":       round(random.uniform(10, 90), 1),
            "Status":         status,
        }
        rows.append(row)
    return rows


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def get_dataset_info():
    """
    Return a comprehensive summary of the dataset.

    Tries to load ``backend/data/dataset.csv``.  Falls back to realistic
    mock data if the file is not found.

    Returns
    -------
    dict
        total_records       : int
        total_features      : int
        columns             : list of str
        column_types        : dict mapping column name to dtype string
        missing_values      : dict mapping column name to count
        missing_percentage  : dict mapping column name to percentage
        numeric_stats       : dict of per-column stats (min, max, mean, std, median)
        class_distribution  : dict mapping class label to count
        sample_data         : list of dicts (first 10 rows)
        data_source         : str ('file' or 'mock')
    """
    try:
        import pandas as pd  # lazy import so the module works without pandas

        if not os.path.isfile(_DATASET_PATH):
            raise FileNotFoundError(_DATASET_PATH)

        df = pd.read_csv(_DATASET_PATH)
        logger.info("Loaded dataset from '%s' (%d rows).", _DATASET_PATH, len(df))

        total_records = len(df)
        total_features = len(df.columns) - 1  # exclude target
        columns = df.columns.tolist()
        column_types = {col: str(df[col].dtype) for col in columns}

        # Missing values
        mv_counts = df.isnull().sum().to_dict()
        mv_pcts = {
            col: round(cnt / total_records * 100, 2)
            for col, cnt in mv_counts.items()
        }

        # Class distribution
        class_dist = {}
        for candidate in ("Status", "target", "label", "Label", "Target"):
            if candidate in df.columns:
                class_dist = df[candidate].value_counts().to_dict()
                class_dist = {str(k): int(v) for k, v in class_dist.items()}
                break

        numeric_stats = _build_numeric_stats(df)
        sample_data = df.head(10).fillna("").to_dict(orient="records")

        return {
            "total_records": total_records,
            "total_features": total_features,
            "columns": columns,
            "column_types": column_types,
            "missing_values": {col: int(v) for col, v in mv_counts.items()},
            "missing_percentage": mv_pcts,
            "numeric_stats": numeric_stats,
            "class_distribution": class_dist,
            "sample_data": sample_data,
            "data_source": "file",
        }

    except FileNotFoundError:
        logger.warning(
            "Dataset file not found at '%s'. Returning mock dataset info.",
            _DATASET_PATH,
        )
    except Exception as exc:
        logger.error("Failed to load dataset: %s. Returning mock data.", exc)

    # ------------------------------------------------------------------
    # Mock fallback
    # ------------------------------------------------------------------
    total_records = 5000
    total_features = len(SENSOR_COLUMNS)

    # Simulate a tiny number of missing values
    missing_values = {col: 0 for col in ALL_COLUMNS}
    missing_values["Humidity_pct"] = 12
    missing_values["Vibration_mmps"] = 7

    missing_percentage = {
        col: round(cnt / total_records * 100, 2)
        for col, cnt in missing_values.items()
    }

    return {
        "total_records": total_records,
        "total_features": total_features,
        "columns": ALL_COLUMNS,
        "column_types": _COLUMN_TYPES,
        "missing_values": missing_values,
        "missing_percentage": missing_percentage,
        "numeric_stats": _mock_numeric_stats(),
        "class_distribution": _MOCK_CLASS_DIST,
        "sample_data": _mock_sample_rows(10),
        "data_source": "mock",
    }
