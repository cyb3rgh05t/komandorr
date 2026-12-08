from pydantic_settings import BaseSettings
from typing import List
import json
from pathlib import Path


def load_config_json():
    """Load configuration from config.json file"""
    config_path = Path(__file__).parent.parent / "data" / "config.json"
    if config_path.exists():
        try:
            with open(config_path, "r") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


class Settings(BaseSettings):
    """Application settings loaded from environment variables and config.json"""

    # Server Configuration
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = False

    # Logging Configuration
    LOG_LEVEL: str = "INFO"
    LOG_FILE: str = "logs/komandorr.log"
    LOG_ENABLE_FILE: bool = True
    LOG_SHOW_TIMESTAMP_CONSOLE: bool = False
    LOG_SHOW_LOCATION_FILE: bool = True

    # Timezone Configuration
    TZ: str = "UTC"

    # GitHub Configuration (optional - for higher API rate limits)
    GITHUB_TOKEN: str = ""

    # TMDB Configuration (for invite redemption backgrounds)
    TMDB_API_KEY: str = ""

    # VoDWisharr Configuration (optional)
    OVERSEERR_URL: str = ""
    OVERSEERR_API_KEY: str = ""
    DEFAULT_EMAIL_DOMAIN: str = ""

    # Plex Configuration
    PLEX_SERVER_URL: str = ""
    PLEX_SERVER_TOKEN: str = ""
    PLEX_SERVER_NAME: str = "Plex Server"
    PLEX_INSTANCES: list = []

    # Uploader Configuration
    UPLOADER_BASE_URL: str = ""

    # StreamNet Webplayer Admin Dashboard Configuration
    WEBPLAYER_BASE_URL: str = ""
    WEBPLAYER_USERNAME: str = ""
    WEBPLAYER_PASSWORD: str = ""

    # VOD Panel (Nimbus Admin API) used for VOD Sync live connections
    VODPANEL_URL: str = ""
    VODPANEL_ACCESS_CODE: str = ""
    VODPANEL_API_KEY: str = ""

    # VPN Proxy Manager Configuration (multi-instance)
    VPN_PROXY_URL: str = ""
    VPN_PROXY_API_KEY: str = ""
    VPN_PROXY_INSTANCES: list = []

    # Posterizarr Configuration
    POSTERIZARR_URL: str = ""
    POSTERIZARR_API_KEY: str = ""
    POSTERIZARR_INSTANCES: list = []

    # NFS Mount Manager Configuration (multi-instance)
    NFS_MOUNT_INSTANCES: list = []

    # Autoscan Configuration (multi-instance, optional Basic Auth)
    AUTOSCAN_INSTANCES: list = []

    # CORS Configuration
    CORS_ORIGINS: str = "http://localhost:3000"

    # Basic Authentication (defaults - can be overridden by config.json)
    ENABLE_AUTH: bool = False
    AUTH_USERNAME: str = "admin"
    AUTH_PASSWORD: str = "admin"

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        # Override with config.json values if they exist
        config_data = load_config_json()
        if "auth" in config_data:
            auth_config = config_data["auth"]
            self.ENABLE_AUTH = auth_config.get("enabled", self.ENABLE_AUTH)
            self.AUTH_USERNAME = auth_config.get("username", self.AUTH_USERNAME)
            self.AUTH_PASSWORD = auth_config.get("password", self.AUTH_PASSWORD)
        if "logging" in config_data:
            logging_config = config_data["logging"]
            self.LOG_LEVEL = logging_config.get("level", self.LOG_LEVEL)
            self.LOG_ENABLE_FILE = logging_config.get(
                "enable_file", self.LOG_ENABLE_FILE
            )
        if "general" in config_data:
            general_config = config_data["general"]
            self.TZ = general_config.get("timezone", self.TZ)
        if "api" in config_data:
            api_config = config_data["api"]
            self.GITHUB_TOKEN = api_config.get("github_token", self.GITHUB_TOKEN)
            self.TMDB_API_KEY = api_config.get("tmdb_api_key", self.TMDB_API_KEY)
        if "overseerr" in config_data:
            overseerr_config = config_data["overseerr"]
            self.OVERSEERR_URL = overseerr_config.get("url", self.OVERSEERR_URL)
            self.OVERSEERR_API_KEY = overseerr_config.get(
                "api_key", self.OVERSEERR_API_KEY
            )
            self.DEFAULT_EMAIL_DOMAIN = overseerr_config.get(
                "email_domain", self.DEFAULT_EMAIL_DOMAIN
            )
        if "plex" in config_data:
            plex_config = config_data["plex"]
            # New multi-instance format
            if "instances" in plex_config:
                self.PLEX_INSTANCES = plex_config["instances"]
                # Set first instance as default for backward compat
                if self.PLEX_INSTANCES:
                    first = self.PLEX_INSTANCES[0]
                    self.PLEX_SERVER_URL = first.get("url", "")
                    self.PLEX_SERVER_TOKEN = first.get("token", "")
                    self.PLEX_SERVER_NAME = first.get("server_name", "Plex Server")
            else:
                # Backward compat: old single-server format
                self.PLEX_SERVER_URL = plex_config.get(
                    "server_url", self.PLEX_SERVER_URL
                )
                self.PLEX_SERVER_TOKEN = plex_config.get(
                    "server_token", self.PLEX_SERVER_TOKEN
                )
                self.PLEX_SERVER_NAME = plex_config.get(
                    "server_name", self.PLEX_SERVER_NAME
                )
                if self.PLEX_SERVER_URL or self.PLEX_SERVER_TOKEN:
                    self.PLEX_INSTANCES = [
                        {
                            "id": "plex-default",
                            "name": self.PLEX_SERVER_NAME,
                            "url": self.PLEX_SERVER_URL,
                            "token": self.PLEX_SERVER_TOKEN,
                            "server_name": self.PLEX_SERVER_NAME,
                        }
                    ]
        if "uploader" in config_data:
            uploader_config = config_data["uploader"]
            self.UPLOADER_BASE_URL = uploader_config.get(
                "base_url", self.UPLOADER_BASE_URL
            )
        if "webplayer" in config_data:
            webplayer_config = config_data["webplayer"]
            self.WEBPLAYER_BASE_URL = webplayer_config.get(
                "base_url", self.WEBPLAYER_BASE_URL
            )
            self.WEBPLAYER_USERNAME = webplayer_config.get(
                "username", self.WEBPLAYER_USERNAME
            )
            self.WEBPLAYER_PASSWORD = webplayer_config.get(
                "password", self.WEBPLAYER_PASSWORD
            )
        if "vod_panel" in config_data:
            vod_panel_config = config_data["vod_panel"]
            self.VODPANEL_URL = vod_panel_config.get("url", self.VODPANEL_URL)
            self.VODPANEL_ACCESS_CODE = vod_panel_config.get(
                "access_code", self.VODPANEL_ACCESS_CODE
            )
            self.VODPANEL_API_KEY = vod_panel_config.get(
                "api_key", self.VODPANEL_API_KEY
            )
        if "vpn_proxy" in config_data:
            vpn_proxy_config = config_data["vpn_proxy"]
            # New multi-instance format
            if "instances" in vpn_proxy_config:
                self.VPN_PROXY_INSTANCES = vpn_proxy_config["instances"]
                if self.VPN_PROXY_INSTANCES:
                    first = self.VPN_PROXY_INSTANCES[0]
                    self.VPN_PROXY_URL = first.get("url", "")
                    self.VPN_PROXY_API_KEY = first.get("api_key", "")
            else:
                # Backward compat: old single-instance format
                self.VPN_PROXY_URL = vpn_proxy_config.get("url", self.VPN_PROXY_URL)
                self.VPN_PROXY_API_KEY = vpn_proxy_config.get(
                    "api_key", self.VPN_PROXY_API_KEY
                )
                if self.VPN_PROXY_URL or self.VPN_PROXY_API_KEY:
                    self.VPN_PROXY_INSTANCES = [
                        {
                            "id": "vpn-default",
                            "name": "VPN Proxy Manager",
                            "url": self.VPN_PROXY_URL,
                            "api_key": self.VPN_PROXY_API_KEY,
                        }
                    ]
        if "posterizarr" in config_data:
            posterizarr_config = config_data["posterizarr"]
            # New multi-instance format
            if "instances" in posterizarr_config:
                self.POSTERIZARR_INSTANCES = posterizarr_config["instances"]
                # Set first instance as default for backward compat
                if self.POSTERIZARR_INSTANCES:
                    first = self.POSTERIZARR_INSTANCES[0]
                    self.POSTERIZARR_URL = first.get("url", "")
                    self.POSTERIZARR_API_KEY = first.get("api_key", "")
            else:
                # Backward compat: old single-instance format
                self.POSTERIZARR_URL = posterizarr_config.get(
                    "url", self.POSTERIZARR_URL
                )
                self.POSTERIZARR_API_KEY = posterizarr_config.get(
                    "api_key", self.POSTERIZARR_API_KEY
                )
                if self.POSTERIZARR_URL or self.POSTERIZARR_API_KEY:
                    self.POSTERIZARR_INSTANCES = [
                        {
                            "id": "posterizarr-default",
                            "name": "Posterizarr",
                            "url": self.POSTERIZARR_URL,
                            "api_key": self.POSTERIZARR_API_KEY,
                        }
                    ]
        if "nfs_mount" in config_data:
            nfs_mount_config = config_data["nfs_mount"]
            # New multi-instance format
            if "instances" in nfs_mount_config:
                self.NFS_MOUNT_INSTANCES = nfs_mount_config["instances"]
            # Backward compat: old single-manager format
            elif nfs_mount_config.get("url") or nfs_mount_config.get("api_key"):
                self.NFS_MOUNT_INSTANCES = [
                    {
                        "id": "nfs-default",
                        "name": "NFS Mount Manager",
                        "url": nfs_mount_config.get("url", ""),
                        "api_key": nfs_mount_config.get("api_key", ""),
                    }
                ]
        if "autoscan" in config_data:
            autoscan_config = config_data["autoscan"]
            if "instances" in autoscan_config:
                self.AUTOSCAN_INSTANCES = autoscan_config["instances"]
            elif autoscan_config.get("url"):
                self.AUTOSCAN_INSTANCES = [
                    {
                        "id": "autoscan-default",
                        "name": "Autoscan",
                        "url": autoscan_config.get("url", ""),
                        "username": autoscan_config.get("username", ""),
                        "password": autoscan_config.get("password", ""),
                    }
                ]

    @property
    def cors_origins_list(self) -> List[str]:
        """Parse CORS origins from comma-separated string"""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",")]

    class Config:
        case_sensitive = True
        # No env_file - only use environment variables from docker-compose/runtime
        # All application settings come from config.json


settings = Settings()
