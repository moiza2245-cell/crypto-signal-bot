"""
Configuration settings for the Crypto Trading Bot
"""
import os
from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    # Application settings
    APP_NAME: str = "Crypto Trading Bot"
    DEBUG: bool = False
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    
    # Binance API settings (public endpoints don't require keys)
    BINANCE_API_URL: str = "https://api.binance.com"
    BINANCE_WS_URL: str = "wss://stream.binance.com:9443/ws"
    
    # Analysis settings
    UPDATE_INTERVAL_SECONDS: int = 60  # Update every 60 seconds
    SCAN_INTERVAL_MINUTES: int = 15    # Full market scan every 15 minutes
    TIMEFRAME: str = "15m"            # 15-minute candles for analysis
    
    # Trading pairs to analyze
    QUOTE_CURRENCY: str = "USDT"
    MIN_VOLUME_24H: float = 1000000    # Minimum $1M 24h volume filter
    
    # Technical analysis parameters
    RSI_PERIOD: int = 14
    RSI_OVERBOUGHT: float = 70
    RSI_OVERSOLD: float = 30
    
    EMA_FAST: int = 12
    EMA_SLOW: int = 26
    
    BB_PERIOD: int = 20
    BB_STD_DEV: float = 2.0
    
    STOCH_K: int = 14
    STOCH_D: int = 3
    
    # Risk management
    DEFAULT_RISK_REWARD_RATIO: float = 2.0  # 1:2 risk-reward
    MAX_POSITION_SIZE_PERCENT: float = 5.0  # Max 5% per trade
    STOP_LOSS_PERCENT: float = 2.0         # Default 2% SL
    TAKE_PROFIT_PERCENT: float = 4.0       # Default 4% TP
    
    # News settings
    NEWS_UPDATE_INTERVAL_MINUTES: int = 30
    SENTIMENT_THRESHOLD: float = 0.3       # Sentiment change threshold
    
    # Top coins selection
    TOP_COINS_COUNT: int = 3               # Show top 3 coins
    
    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
