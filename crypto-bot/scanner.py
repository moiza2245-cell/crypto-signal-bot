"""
Market Scanner
Scans all Binance USDT pairs and identifies top trading opportunities
"""
import ccxt.async_support as ccxt
import pandas as pd
import asyncio
from typing import List, Dict, Optional
from datetime import datetime
from config import settings
from analyzer import TechnicalAnalyzer


class MarketScanner:
    """Scans cryptocurrency market for best trading opportunities"""
    
    def __init__(self):
        self.analyzer = TechnicalAnalyzer()
        self.exchange = None
        self.all_pairs = []
        self.market_data = {}
        
    async def initialize(self):
        """Initialize exchange connection"""
        self.exchange = ccxt.binance({
            'enableRateLimit': True,
            'options': {
                'defaultType': 'spot',
            }
        })
        
    async def close(self):
        """Close exchange connection"""
        if self.exchange:
            await self.exchange.close()
            
    async def get_all_usdt_pairs(self) -> List[str]:
        """Get all USDT trading pairs from Binance"""
        try:
            await self.initialize()
            markets = await self.exchange.load_markets()
            
            usdt_pairs = []
            for symbol, market in markets.items():
                if (market['quote'] == 'USDT' and 
                    market['active'] and 
                    not market['future'] and
                    not market['option']):
                    usdt_pairs.append(symbol)
            
            await self.close()
            return sorted(usdt_pairs)
        except Exception as e:
            print(f"Error fetching pairs: {e}")
            return []
    
    async def fetch_ohlcv(self, symbol: str, timeframe: str = '15m', limit: int = 100) -> Optional[pd.DataFrame]:
        """Fetch OHLCV data for a symbol"""
        try:
            if not self.exchange:
                await self.initialize()
            
            ohlcv = await self.exchange.fetch_ohlcv(symbol, timeframe=timeframe, limit=limit)
            
            if not ohlcv or len(ohlcv) < 50:
                return None
            
            df = pd.DataFrame(ohlcv, columns=['timestamp', 'open', 'high', 'low', 'close', 'volume'])
            df['timestamp'] = pd.to_datetime(df['timestamp'], unit='ms')
            
            return df
        except Exception as e:
            return None
    
    async def analyze_pair(self, symbol: str) -> Optional[Dict]:
        """Analyze a single trading pair"""
        try:
            df = await self.fetch_ohlcv(symbol)
            
            if df is None or len(df) < 50:
                return None
            
            # Calculate indicators
            df = self.analyzer.calculate_all_indicators(df)
            
            # Detect patterns
            patterns = self.analyzer.detect_candlestick_patterns(df)
            
            # Generate signal
            signal = self.analyzer.generate_signal(df, patterns)
            
            # Calculate TP/SL
            tp_sl = self.analyzer.calculate_tp_sl(df, signal['signal'])
            
            # Get latest price data
            latest = df.iloc[-1]
            
            # Calculate additional metrics
            price_change_24h = ((latest['close'] - df.iloc[-20]['close']) / df.iloc[-20]['close']) * 100 if len(df) >= 20 else 0
            volatility = (df['high'].iloc[-20:].max() - df['low'].iloc[-20:].min()) / df['close'].iloc[-20] * 100
            
            return {
                'symbol': symbol,
                'price': round(latest['close'], 8),
                'price_change_24h': round(price_change_24h, 2),
                'volume_24h': round(latest['volume'] * latest['close'], 2),
                'volatility': round(volatility, 2),
                'signal': signal['signal'],
                'signal_strength': signal['strength'],
                'bullish_score': signal['bullish_score'],
                'bearish_score': signal['bearish_score'],
                'reasons': signal['reasons'],
                'patterns': [p['name'] for p in patterns],
                'tp_sl': tp_sl,
                'indicators': {
                    'rsi': round(latest.get('rsi_14', 0), 2),
                    'macd': round(latest.get('macd', 0), 8),
                    'adx': round(latest.get('adx', 0), 2),
                    'stoch_k': round(latest.get('stoch_k', 0), 2),
                    'above_ema_200': bool(latest['close'] > latest.get('ema_200', 0))
                },
                'timestamp': datetime.now().isoformat()
            }
        except Exception as e:
            return None
    
    async def scan_market(self, max_pairs: int = None) -> List[Dict]:
        """Scan entire market and return analyzed data for all pairs"""
        if not self.all_pairs:
            self.all_pairs = await self.get_all_usdt_pairs()
        
        pairs_to_scan = self.all_pairs[:max_pairs] if max_pairs else self.all_pairs
        
        # Filter by minimum volume first (using ticker data)
        try:
            await self.initialize()
            tickers = await self.exchange.fetch_tickers()
            await self.close()
            
            # Filter pairs with sufficient volume
            high_volume_pairs = []
            for pair in pairs_to_scan:
                if pair in tickers:
                    volume_usdt = tickers[pair].get('quoteVolume', 0)
                    if volume_usdt >= settings.MIN_VOLUME_24H:
                        high_volume_pairs.append(pair)
            
            pairs_to_scan = high_volume_pairs
        except Exception as e:
            print(f"Error filtering by volume: {e}")
        
        # Analyze pairs in batches to avoid rate limits
        results = []
        batch_size = 20
        
        for i in range(0, len(pairs_to_scan), batch_size):
            batch = pairs_to_scan[i:i+batch_size]
            tasks = [self.analyze_pair(pair) for pair in batch]
            batch_results = await asyncio.gather(*tasks)
            
            for result in batch_results:
                if result:
                    results.append(result)
            
            # Small delay between batches
            if i + batch_size < len(pairs_to_scan):
                await asyncio.sleep(1)
        
        return results
    
    def rank_opportunities(self, analyzed_pairs: List[Dict]) -> List[Dict]:
        """Rank pairs by opportunity score and return top opportunities"""
        
        def calculate_opportunity_score(data: Dict) -> float:
            """Calculate overall opportunity score"""
            score = 0
            
            # Signal strength (most important)
            if data['signal'] in ['BUY', 'SELL']:
                score += data['signal_strength'] * 40
            
            # Trend alignment
            if data['indicators']['adx'] > 25:
                score += 15
            
            # RSI conditions
            rsi = data['indicators']['rsi']
            if 30 < rsi < 70:  # Neutral RSI is good for trend following
                score += 10
            elif rsi < 30 or rsi > 70:  # Extreme RSI for reversals
                score += 15
            
            # Volume (liquidity)
            if data['volume_24h'] > 10000000:  # $10M+
                score += 10
            elif data['volume_24h'] > 1000000:  # $1M+
                score += 5
            
            # Pattern detection
            if data['patterns']:
                score += len(data['patterns']) * 5
            
            # Risk-reward ratio
            if data['tp_sl'] and data['tp_sl'].get('risk_reward_ratio', 0) >= 2:
                score += 10
            
            return score
        
        # Score and sort
        scored_pairs = []
        for pair in analyzed_pairs:
            score = calculate_opportunity_score(pair)
            pair_with_score = pair.copy()
            pair_with_score['opportunity_score'] = round(score, 2)
            scored_pairs.append(pair_with_score)
        
        # Sort by score descending
        scored_pairs.sort(key=lambda x: x['opportunity_score'], reverse=True)
        
        return scored_pairs
    
    async def get_top_opportunities(self, count: int = 3) -> List[Dict]:
        """Get top N trading opportunities"""
        analyzed = await self.scan_market()
        ranked = self.rank_opportunities(analyzed)
        return ranked[:count]
