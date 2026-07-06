# Crypto Trading Bot - Advanced Market Analysis

A professional 24/7 cryptocurrency trading bot that analyzes Binance market data, performs technical analysis, monitors news sentiment, and identifies top trading opportunities.

## Features

- **Real-time Market Data**: Connects to Binance public API for live price updates
- **Technical Analysis**: Multiple indicators (RSI, MACD, EMA, SMA, Bollinger Bands, Stochastic)
- **Candlestick Pattern Recognition**: Detects Doji, Hammer, Engulfing, and other patterns
- **News Sentiment Analysis**: Integrates crypto news for market sentiment
- **Top 3 Coins Selector**: Identifies best trending coins every 15 minutes
- **Risk Management**: Calculates optimal Take Profit (TP) and Stop Loss (SL)
- **Web Interface**: Accessible from any device via web browser
- **24/7 Operation**: Runs continuously on cloud infrastructure

## Architecture

```
crypto-bot/
├── app.py                 # Main FastAPI application
├── analyzer.py            # Technical analysis engine
├── scanner.py             # Market scanner for top coins
├── news_fetcher.py        # News and sentiment analysis
├── config.py              # Configuration settings
├── requirements.txt       # Python dependencies
├── Dockerfile             # Container configuration
├── docker-compose.yml     # Docker orchestration
├── run.sh                 # Deployment script
└── templates/
    └── index.html         # Web interface
```

## Setup Instructions

### Prerequisites
- Docker and Docker Compose installed
- Or Python 3.9+ with pip

### Quick Start with Docker

```bash
# Build and run the bot
docker-compose up --build -d

# View logs
docker-compose logs -f

# Stop the bot
docker-compose down
```

### Manual Installation

```bash
# Install dependencies
pip install -r requirements.txt

# Run the bot
python app.py
```

## Access the Bot

Once running, access the web interface at:
- Local: `http://localhost:8000`
- Network: `http://YOUR_IP:8000`

## API Endpoints

- `GET /` - Web dashboard
- `GET /api/signals` - Current top 3 trading signals
- `GET /api/market` - Full market analysis
- `GET /api/health` - Health check endpoint

## Configuration

Edit `config.py` to customize:
- API keys (optional, for future trading features)
- Analysis parameters
- Risk tolerance settings
- Update intervals

## Important Notes

⚠️ **Disclaimer**: This bot is for educational and informational purposes only. Cryptocurrency trading involves significant risk. Past performance does not guarantee future results. Always do your own research before making investment decisions.

## Deployment for 24/7 Operation

To ensure the bot runs 24/7 even when your laptop is off:

1. **Cloud Deployment Options**:
   - Deploy to AWS, Google Cloud, or DigitalOcean
   - Use services like Heroku, Render, or Railway
   - Set up on a VPS (Virtual Private Server)

2. **Docker Deployment**:
   ```bash
   # On your cloud server
   git clone <your-repo>
   cd crypto-bot
   docker-compose up -d
   ```

3. **Access from Any Device**:
   - The web interface is accessible from any device with internet
   - No need to keep your laptop running

## Technologies Used

- **Backend**: Python, FastAPI
- **Data**: CCXT (Binance API), Pandas, TA-Lib
- **Analysis**: Technical indicators, pattern recognition
- **Frontend**: HTML, CSS, JavaScript (real-time updates)
- **Deployment**: Docker, Docker Compose
