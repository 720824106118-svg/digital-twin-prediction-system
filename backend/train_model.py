"""
train_model.py
--------------
Generates a realistic 5,000-record industrial digital twin sensor dataset,
trains a high-accuracy multi-class RandomForestClassifier, and serializes
the trained model and label encoder to backend/models/.
"""

import os
import random
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import classification_report, accuracy_score, confusion_matrix, roc_auc_score
import joblib

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_DATA_DIR = os.path.join(_BASE_DIR, "data")
_MODELS_DIR = os.path.join(_BASE_DIR, "models")
_CSV_PATH = os.path.join(_DATA_DIR, "dataset.csv")
_MODEL_PATH = os.path.join(_MODELS_DIR, "model.pkl")
_ENCODER_PATH = os.path.join(_MODELS_DIR, "label_encoder.pkl")

def generate_dataset(n_records=5000, seed=42):
    """Generate 5,000 realistic industrial sensor readings."""
    np.random.seed(seed)
    random.seed(seed)

    os.makedirs(_DATA_DIR, exist_ok=True)
    os.makedirs(_MODELS_DIR, exist_ok=True)

    records = []
    # Target proportions: Normal ~60%, Warning ~25%, Critical ~15%
    n_normal = int(n_records * 0.60)
    n_warning = int(n_records * 0.25)
    n_critical = n_records - n_normal - n_warning

    specs = [
        ("Normal", n_normal, {
            "temp": (42.0, 68.0),
            "vib": (0.8, 3.8),
            "press": (3.5, 7.5),
            "hum": (30.0, 65.0),
            "rpm": (1400, 2400),
            "curr": (4.0, 12.0),
            "volt": (218.0, 232.0),
            "load": (25.0, 72.0)
        }),
        ("Warning", n_warning, {
            "temp": (72.0, 92.0),
            "vib": (4.8, 7.8),
            "press": (8.0, 11.5),
            "hum": (68.0, 84.0),
            "rpm": (2500, 3600),
            "curr": (13.5, 22.0),
            "volt": (195.0, 212.0),
            "load": (75.0, 91.0)
        }),
        ("Critical", n_critical, {
            "temp": (95.0, 125.0),
            "vib": (8.2, 14.5),
            "press": (12.0, 16.5),
            "hum": (82.0, 96.0),
            "rpm": (3700, 4800),
            "curr": (23.0, 42.0),
            "volt": (175.0, 192.0),
            "load": (92.0, 100.0)
        })
    ]

    for status, count, r in specs:
        for _ in range(count):
            temp = np.random.uniform(r["temp"][0], r["temp"][1])
            vib = np.random.uniform(r["vib"][0], r["vib"][1])
            press = np.random.uniform(r["press"][0], r["press"][1])
            hum = np.random.uniform(r["hum"][0], r["hum"][1])
            rpm = np.random.uniform(r["rpm"][0], r["rpm"][1])
            curr = np.random.uniform(r["curr"][0], r["curr"][1])
            volt = np.random.uniform(r["volt"][0], r["volt"][1])
            load = np.random.uniform(r["load"][0], r["load"][1])

            # Add subtle natural sensor noise
            temp += np.random.normal(0, 1.2)
            vib += np.random.normal(0, 0.2)
            press += np.random.normal(0, 0.25)
            hum += np.random.normal(0, 1.5)
            curr += np.random.normal(0, 0.4)

            records.append({
                "Temperature_C": round(float(temp), 2),
                "Vibration_mmps": round(float(max(vib, 0.05)), 3),
                "Pressure_bar": round(float(max(press, 0.1)), 2),
                "Humidity_pct": round(float(np.clip(hum, 5.0, 99.0)), 1),
                "RPM": round(float(max(rpm, 100)), 0),
                "Current_A": round(float(max(curr, 0.5)), 2),
                "Voltage_V": round(float(volt), 1),
                "Load_pct": round(float(np.clip(load, 1.0, 100.0)), 1),
                "Status": status
            })

    # Shuffle records
    random.shuffle(records)
    df = pd.DataFrame(records)

    # Introduce minor missing values in ~15 records to demonstrate robust missing value analysis
    missing_indices = np.random.choice(len(df), size=18, replace=False)
    for idx in missing_indices[:9]:
        df.loc[idx, "Humidity_pct"] = np.nan
    for idx in missing_indices[9:]:
        df.loc[idx, "Vibration_mmps"] = np.nan

    df.to_csv(_CSV_PATH, index=False)
    print(f"[OK] Generated dataset with {len(df)} records at: {_CSV_PATH}")
    return df

def train_and_export():
    """Train RandomForest model and export .pkl artifacts."""
    df = generate_dataset()

    # Fill NaN for training
    df_clean = df.copy()
    df_clean["Humidity_pct"] = df_clean["Humidity_pct"].fillna(df_clean["Humidity_pct"].median())
    df_clean["Vibration_mmps"] = df_clean["Vibration_mmps"].fillna(df_clean["Vibration_mmps"].median())

    feature_cols = [
        "Temperature_C", "Vibration_mmps", "Pressure_bar", "Humidity_pct",
        "RPM", "Current_A", "Voltage_V", "Load_pct"
    ]
    X = df_clean[feature_cols]

    # Explicit class mapping: Normal=0, Warning=1, Critical=2
    label_map = {"Normal": 0, "Warning": 1, "Critical": 2}
    y_encoded = df_clean["Status"].map(label_map).values

    X_train, X_test, y_train, y_test = train_test_split(
        X, y_encoded, test_size=0.20, random_state=42, stratify=y_encoded
    )

    clf = RandomForestClassifier(
        n_estimators=120,
        max_depth=12,
        min_samples_split=4,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1
    )
    clf.fit(X_train, y_train)

    y_pred = clf.predict(X_test)
    y_prob = clf.predict_proba(X_test)
    acc = accuracy_score(y_test, y_pred)
    roc_auc = roc_auc_score(y_test, y_prob, multi_class="ovr")

    target_names = ["Normal", "Warning", "Critical"]
    print(f"Model Training Finished!")
    print(f"Test Accuracy : {acc * 100:.2f}%")
    print(f"ROC AUC Score : {roc_auc:.4f}")
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, target_names=target_names))

    cm = confusion_matrix(y_test, y_pred)
    print("Confusion Matrix:\n", cm)

    le = LabelEncoder()
    le.classes_ = np.array(["Normal", "Warning", "Critical"])

    # Save artifacts
    joblib.dump(clf, _MODEL_PATH)
    joblib.dump(le, _ENCODER_PATH)
    print(f"\n[OK] Model successfully saved to: {_MODEL_PATH}")
    print(f"[OK] Label encoder saved to: {_ENCODER_PATH}")
    print(f"\n[OK] Model successfully saved to: {_MODEL_PATH}")
    print(f"[OK] Label encoder saved to: {_ENCODER_PATH}")

if __name__ == "__main__":
    train_and_export()
