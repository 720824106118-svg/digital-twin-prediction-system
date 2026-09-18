"""
model_loader.py
---------------
Singleton model loader for the Digital Twin Prediction System.
Loads a trained scikit-learn model (and optional label encoder) from disk
using joblib and caches them in memory after the first load.
"""

import os
import logging
import joblib

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_MODELS_DIR = os.path.join(_BASE_DIR, "models")
_MODEL_PATH = os.path.join(_MODELS_DIR, "model.pkl")
_LABEL_ENCODER_PATH = os.path.join(_MODELS_DIR, "label_encoder.pkl")

# ---------------------------------------------------------------------------
# In-memory cache (module-level singletons)
# ---------------------------------------------------------------------------
_model = None
_label_encoder = None
_model_loaded = False
_label_encoder_loaded = False


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _load_model():
    """Load the model from disk into the module-level cache (once)."""
    global _model, _model_loaded

    if _model_loaded:
        return

    if not os.path.isfile(_MODEL_PATH):
        logger.warning(
            "Model file not found at '%s'. "
            "Predictions will fall back to mock mode.",
            _MODEL_PATH,
        )
        _model_loaded = True
        return

    try:
        _model = joblib.load(_MODEL_PATH)
        logger.info(
            "Model loaded successfully from '%s' (type: %s).",
            _MODEL_PATH,
            type(_model).__name__,
        )
    except Exception as exc:
        logger.error("Failed to load model from '%s': %s", _MODEL_PATH, exc)
    finally:
        _model_loaded = True


def _load_label_encoder():
    """Load the label encoder from disk into the module-level cache (once)."""
    global _label_encoder, _label_encoder_loaded

    if _label_encoder_loaded:
        return

    if not os.path.isfile(_LABEL_ENCODER_PATH):
        logger.info(
            "Label encoder file not found at '%s'. "
            "Numeric class indices will be used instead.",
            _LABEL_ENCODER_PATH,
        )
        _label_encoder_loaded = True
        return

    try:
        _label_encoder = joblib.load(_LABEL_ENCODER_PATH)
        logger.info(
            "Label encoder loaded successfully from '%s'.",
            _LABEL_ENCODER_PATH,
        )
    except Exception as exc:
        logger.error(
            "Failed to load label encoder from '%s': %s",
            _LABEL_ENCODER_PATH,
            exc,
        )
    finally:
        _label_encoder_loaded = True


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def get_model():
    """
    Return the cached model, loading it from disk on the first call.

    Returns
    -------
    sklearn estimator or None
        The trained model, or None if the file was not found or could not
        be loaded.
    """
    _load_model()
    return _model


def get_label_encoder():
    """
    Return the cached label encoder, loading it from disk on the first call.

    Returns
    -------
    sklearn LabelEncoder or None
        The label encoder, or None if the file was not found or could not
        be loaded.
    """
    _load_label_encoder()
    return _label_encoder


def get_model_info():
    """
    Return a dict describing the loaded model.

    Returns
    -------
    dict with keys:
        model_loaded         : bool
        model_class          : str or None  - class name of the estimator
        feature_count        : int or None  - number of features expected
        label_encoder_loaded : bool
    """
    model = get_model()
    label_encoder = get_label_encoder()

    info = {
        "model_loaded": model is not None,
        "model_class": None,
        "feature_count": None,
        "label_encoder_loaded": label_encoder is not None,
    }

    if model is not None:
        info["model_class"] = type(model).__name__

        # Try common sklearn attribute names for feature count
        for attr in ("n_features_in_", "n_features_", "max_features_"):
            val = getattr(model, attr, None)
            if val is not None:
                info["feature_count"] = int(val)
                break

    return info
