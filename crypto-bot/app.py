"""
Main FastAPI Application
Web server and API endpoints for the Crypto Trading Bot
"""
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.templating import Jinja2Templates
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import List, Dict, Optional
from datetime import datetime
import asyncio
import os

from config import settings
from scanner import MarketScanner
from news_fetcher import NewsFetcher
from analyzer import TechnicalAnalyzer

# Initialize FastAPI app
app = FastAPI(
    title=settings.APP_NAME,
    description="Advanced cryptocurrency trading bot with technical analysis and market scanning",
    version="1.0.0"
)

# Templates setup
templates_path = os.path.join(os.path.dirname(__file__), "templates")
os.makedirs(templates_path, exist_ok=True)
templates = Jinja2Templates(directory=templates_path)

# Global state
scanner = MarketScanner()
news_fetcher = NewsFetcher()
analyzer = TechnicalAnalyzer()

# Cache for results
market_cache = {
    'top_coins': [],
    'all_analysis': [],
    'news': [],
    'sentiment': {},
    'last_update': None,
    'last_scan': None
}


@app.on_event("startup")
async def startup_event():
    """Initialize on startup"""
    print(f"🚀 Starting {settings.APP_NAME}...")
    print(f"📊 Update interval: {settings.UPDATE_INTERVAL_SECONDS}s")
    print(f"🔍 Scan interval: {settings.SCAN_INTERVAL_MINUTES}m")
    
    # Start background tasks
    asyncio.create_task(background_scanner())
    asyncio.create_task(background_news_fetcher())


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown"""
    print("🛑 Shutting down...")
    await scanner.close()


async def background_scanner():
    """Background task to continuously scan the market"""
    while True:
        try:
            print(f"\n⏰ [{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] Starting market scan...")
            
            # Get top opportunities
            top_coins = await scanner.get_top_opportunities(count=settings.TOP_COINS_COUNT)
            
            # Store in cache
            market_cache['top_coins'] = top_coins
            market_cache['last_scan'] = datetime.now().isoformat()
            
            print(f"✅ Found {len(top_coins)} top opportunities")
            
            # Wait for next scan
            await asyncio.sleep(settings.SCAN_INTERVAL_MINUTES * 60)
            
        except Exception as e:
            print(f"❌ Error in background scanner: {e}")
            await asyncio.sleep(60)  # Wait 1 minute before retry


async def background_news_fetcher():
    """Background task to fetch news periodically"""
    while True:
        try:
            print(f"📰 Fetching latest news...")
            
            # Fetch news
            news = await news_fetcher.fetch_news(limit=20)
            sentiment = news_fetcher.get_market_sentiment_summary(news)
            
            # Store in cache
            market_cache['news'] = news
            market_cache['sentiment'] = sentiment
            
            print(f"✅ Fetched {len(news)} news articles")
            print(f"📈 Market sentiment: {sentiment['overall_sentiment']}")
            
            # Wait for next update
            await asyncio.sleep(settings.NEWS_UPDATE_INTERVAL_MINUTES * 60)
            
        except Exception as e:
            print(f"❌ Error fetching news: {e}")
            await asyncio.sleep(300)  # Wait 5 minutes before retry


@app.get("/", response_class=HTMLResponse)
async def root(request: Request):
    """Serve the main dashboard"""
    return templates.TemplateResponse("index.html", {
        "request": request,
        "app_name": settings.APP_NAME,
        "last_update": market_cache['last_update'],
        "last_scan": market_cache['last_scan']
    })


@app.get("/api/signals")
async def get_signals():
    """Get current top 3 trading signals"""
    return {
        'success': True,
        'data': market_cache['top_coins'],
        'count': len(market_cache['top_coins']),
        'last_scan': market_cache['last_scan'],
        'next_scan_in': f"{settings.SCAN_INTERVAL_MINUTES} minutes"
    }


@app.get("/api/market")
async def get_full_market_analysis():
    """Get complete market analysis"""
    return {
        'success': True,
        'top_coins': market_cache['top_coins'],
        'sentiment': market_cache['sentiment'],
        'last_update': market_cache['last_update'],
        'last_scan': market_cache['last_scan']
    }


@app.get("/api/news")
async def get_news():
    """Get latest crypto news with sentiment"""
    return {
        'success': True,
        'news': market_cache['news'],
        'sentiment_summary': market_cache['sentiment'],
        'count': len(market_cache['news'])
    }


@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {
        'status': 'healthy',
        'app_name': settings.APP_NAME,
        'version': '1.0.0',
        'timestamp': datetime.now().isoformat(),
        'cache_status': {
            'top_coins': len(market_cache['top_coins']) > 0,
            'news': len(market_cache['news']) > 0,
            'last_scan': market_cache['last_scan'],
            'last_update': market_cache['last_update']
        }
    }


@app.get("/api/coin/{symbol}")
async def get_coin_analysis(symbol: str):
    """Get detailed analysis for a specific coin"""
    try:
        # Ensure symbol has USDT suffix
        if not symbol.endswith('USDT'):
            symbol = symbol + 'USDT'
        
        # Analyze the specific coin
        result = await scanner.analyze_pair(symbol)
        
        if result:
            return {
                'success': True,
                'data': result
            }
        else:
            return {
                'success': False,
                'error': 'Could not analyze coin. Insufficient data or invalid symbol.'
            }
    except Exception as e:
        return {
            'success': False,
            'error': str(e)
        }


if __name__ == "__main__":
    import uvicorn
    
    print("=" * 60)
    print(f"🚀 {settings.APP_NAME}")
    print("=" * 60)
    print(f"📡 Server: http://{settings.HOST}:{settings.PORT}")
    print(f"🌐 Dashboard: http://localhost:{settings.PORT}")
    print(f"🔌 API: http://localhost:{settings.PORT}/api/signals")
    print("=" * 60)
    
    uvicorn.run(
        "app:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG
    )
