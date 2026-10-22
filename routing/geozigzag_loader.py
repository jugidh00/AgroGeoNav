"""Locate and import the sibling GeoZigZag repository for one process."""

from __future__ import annotations

import sys
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_GEOZIGZAG_PATH = SCRIPT_DIR.parent.parent / "GeoZigZag"


def import_geozigzag(repository: Path) -> Path:
    """Import GeoZigZag only for this process and return its module file."""

    repository = repository.expanduser().resolve()
    package = repository / "geozigzag"
    if not (package.is_dir() and (package / "__init__.py").is_file()):
        raise RuntimeError(
            f"GeoZigZag was not found at '{repository}'. Expected a geozigzag package directory. "
            "Pass --geozigzag-path with the external repository location."
        )

    sys.path.insert(0, str(repository))
    import geozigzag  # noqa: PLC0415

    module_path = Path(geozigzag.__file__).resolve()
    try:
        module_path.relative_to(package)
    except ValueError as error:
        raise RuntimeError(
            f"Imported GeoZigZag module from '{module_path}', not from '{package}'."
        ) from error
    return module_path
