"""One shared HTTP session that retries dropped connections.

Some networks reset connections to Spotify mid-handshake ("Connection reset by peer").
Instead of crashing, every outside call (Spotify, SeatGeek, zip lookup) tries up to
6 times, waiting a little longer each time. HTTP error codes are not retried.
"""

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

retry = Retry(
    total=5, connect=5, read=5, status=0,
    backoff_factor=0.5,          # waits 0, 1, 2, 4, 8 s between tries
    allowed_methods=None,        # also POST: a reset before the reply means Spotify never answered
    raise_on_status=False,
)
http = requests.Session()
http.mount("https://", HTTPAdapter(max_retries=retry))
http.mount("http://", HTTPAdapter(max_retries=retry))

NetworkError = requests.exceptions.RequestException
