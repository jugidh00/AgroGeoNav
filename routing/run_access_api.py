"""Run the standalone access routing API with its configured local port."""

from __future__ import annotations

import truststore
import logging

# The standalone application must honor the operating system trust store before
# urllib creates its default TLS context.
truststore.inject_into_ssl()
logging.getLogger(__name__).info("Routing API TLS uses the native Windows trust store.")

import uvicorn

from routing.access_api import app
from routing.access_config import load_access_config


if __name__ == "__main__":
    config = load_access_config()
    uvicorn.run(app, host="127.0.0.1", port=config.port)
