"""
Technical Analysis Engine
Performs comprehensive technical analysis including indicators and candlestick patterns
Uses pure pandas/numpy calculations for maximum compatibility
"""
import pandas as pd
import numpy as np
from typing import Dict, List, Optional, Tuple
from datetime import datetime


class TechnicalAnalyzer:
    """Advanced technical analysis engine for cryptocurrency trading"""
    
    def __init__(self):
        self.indicators = {}
    
    def _calculate_ema(self, series: pd.Series, period: int) -> pd.Series:
        """Calculate Exponential Moving Average"""
        return series.ewm(span=period, adjust=False).mean()
    
    def _calculate_rsi(self, series: pd.Series, period: int = 14) -> pd.Series:
        """Calculate Relative Strength Index"""
        delta = series.diff()
        gain = (delta.where(delta > 0, 0)).rolling(window=period).mean()
        loss = (-delta.where(delta < 0, 0)).rolling(window=period).mean()
        rs = gain / loss
        return 100 - (100 / (1 + rs))
    
    def _calculate_macd(self, series: pd.Series, fast: int = 12, slow: int = 26, signal: int = 9) -> Tuple[pd.Series, pd.Series, pd.Series]:
        """Calculate MACD"""
        ema_fast = self._calculate_ema(series, fast)
        ema_slow = self._calculate_ema(series, slow)
        macd_line = ema_fast - ema_slow
        signal_line = self._calculate_ema(macd_line, signal)
        histogram = macd_line - signal_line
        return macd_line, signal_line, histogram
    
    def _calculate_bollinger_bands(self, series: pd.Series, period: int = 20, std_dev: float = 2) -> Tuple[pd.Series, pd.Series, pd.Series]:
        """Calculate Bollinger Bands"""
        middle = series.rolling(window=period).mean()
        std = series.rolling(window=period).std()
        upper = middle + (std * std_dev)
        lower = middle - (std * std_dev)
        return upper, middle, lower
    
    def _calculate_stochastic(self, high: pd.Series, low: pd.Series, close: pd.Series, k_period: int = 14, d_period: int = 3) -> Tuple[pd.Series, pd.Series]:
        """Calculate Stochastic Oscillator"""
        lowest_low = low.rolling(window=k_period).min()
        highest_high = high.rolling(window=k_period).max()
        k = 100 * ((close - lowest_low) / (highest_high - lowest_low))
        d = k.rolling(window=d_period).mean()
        return k, d
    
    def _calculate_adx(self, high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
        """Calculate ADX (Average Directional Index)"""
        plus_dm = high.diff()
        minus_dm = -low.diff()
        
        plus_dm = np.where((plus_dm > minus_dm) & (plus_dm > 0), plus_dm, 0)
        minus_dm = np.where((minus_dm > plus_dm) & (minus_dm > 0), minus_dm, 0)
        
        tr1 = high - low
        tr2 = abs(high - close.shift())
        tr3 = abs(low - close.shift())
        tr = pd.DataFrame([tr1, tr2, tr3]).max()
        
        atr = tr.rolling(window=period).mean()
        
        plus_di = 100 * (pd.Series(plus_dm).rolling(window=period).mean() / atr)
        minus_di = 100 * (pd.Series(minus_dm).rolling(window=period).mean() / atr)
        
        dx = 100 * abs(plus_di - minus_di) / (plus_di + minus_di)
        adx = dx.rolling(window=period).mean()
        
        return adx
    
    def _calculate_atr(self, high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
        """Calculate Average True Range"""
        tr1 = high - low
        tr2 = abs(high - close.shift())
        tr3 = abs(low - close.shift())
        tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
        return tr.rolling(window=period).mean()
    
    def _calculate_obv(self, close: pd.Series, volume: pd.Series) -> pd.Series:
        """Calculate On-Balance Volume"""
        direction = np.sign(close.diff())
        direction.iloc[0] = 0
        return (volume * direction).cumsum()
    
    def _calculate_cci(self, high: pd.Series, low: pd.Series, close: pd.Series, period: int = 20) -> pd.Series:
        """Calculate Commodity Channel Index"""
        tp = (high + low + close) / 3
        sma = tp.rolling(window=period).mean()
        mad = tp.rolling(window=period).apply(lambda x: np.abs(x - x.mean()).mean())
        return (tp - sma) / (0.015 * mad)
    
    def _calculate_willr(self, high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
        """Calculate Williams %R"""
        highest_high = high.rolling(window=period).max()
        lowest_low = low.rolling(window=period).min()
        return -100 * ((highest_high - close) / (highest_high - lowest_low))
    
    def calculate_all_indicators(self, df: pd.DataFrame) -> pd.DataFrame:
        """Calculate all technical indicators for a given dataframe"""
        if df.empty or len(df) < 50:
            return df
            
        # Moving Averages
        df['ema_12'] = self._calculate_ema(df['close'], 12)
        df['ema_26'] = self._calculate_ema(df['close'], 26)
        df['ema_50'] = self._calculate_ema(df['close'], 50)
        df['ema_200'] = self._calculate_ema(df['close'], 200)
        df['sma_20'] = df['close'].rolling(window=20).mean()
        df['sma_50'] = df['close'].rolling(window=50).mean()
        
        # RSI
        df['rsi_14'] = self._calculate_rsi(df['close'], 14)
        
        # MACD
        df['macd'], df['macd_signal'], df['macd_hist'] = self._calculate_macd(df['close'])
        
        # Bollinger Bands
        df['bb_upper'], df['bb_middle'], df['bb_lower'] = self._calculate_bollinger_bands(df['close'])
        
        # Stochastic
        df['stoch_k'], df['stoch_d'] = self._calculate_stochastic(df['high'], df['low'], df['close'])
        
        # ADX (Trend Strength)
        df['adx'] = self._calculate_adx(df['high'], df['low'], df['close'])
        
        # ATR (Volatility)
        df['atr'] = self._calculate_atr(df['high'], df['low'], df['close'])
        
        # OBV (Volume)
        df['obv'] = self._calculate_obv(df['close'], df['volume'])
        
        # CCI
        df['cci'] = self._calculate_cci(df['high'], df['low'], df['close'])
        
        # Williams %R
        df['willr'] = self._calculate_willr(df['high'], df['low'], df['close'])
        
        return df
    
    def detect_candlestick_patterns(self, df: pd.DataFrame) -> List[Dict]:
        """Detect major candlestick patterns"""
        patterns = []
        
        if len(df) < 10:
            return patterns
            
        latest = df.iloc[-1]
        prev = df.iloc[-2]
        prev2 = df.iloc[-3]
        
        # Doji
        if self._is_doji(latest):
            patterns.append({
                'name': 'Doji',
                'type': 'neutral',
                'strength': 0.6,
                'description': 'Market indecision, potential reversal'
            })
        
        # Hammer
        if self._is_hammer(latest):
            patterns.append({
                'name': 'Hammer',
                'type': 'bullish',
                'strength': 0.7,
                'description': 'Potential bullish reversal at support'
            })
        
        # Inverted Hammer
        if self._is_inverted_hammer(latest):
            patterns.append({
                'name': 'Inverted Hammer',
                'type': 'bullish',
                'strength': 0.6,
                'description': 'Potential bullish reversal'
            })
        
        # Shooting Star
        if self._is_shooting_star(latest):
            patterns.append({
                'name': 'Shooting Star',
                'type': 'bearish',
                'strength': 0.7,
                'description': 'Potential bearish reversal at resistance'
            })
        
        # Bullish Engulfing
        if self._is_bullish_engulfing(latest, prev):
            patterns.append({
                'name': 'Bullish Engulfing',
                'type': 'bullish',
                'strength': 0.8,
                'description': 'Strong bullish reversal pattern'
            })
        
        # Bearish Engulfing
        if self._is_bearish_engulfing(latest, prev):
            patterns.append({
                'name': 'Bearish Engulfing',
                'type': 'bearish',
                'strength': 0.8,
                'description': 'Strong bearish reversal pattern'
            })
        
        # Morning Star
        if len(df) >= 3 and self._is_morning_star(latest, prev, prev2):
            patterns.append({
                'name': 'Morning Star',
                'type': 'bullish',
                'strength': 0.85,
                'description': 'Strong bullish reversal pattern'
            })
        
        # Evening Star
        if len(df) >= 3 and self._is_evening_star(latest, prev, prev2):
            patterns.append({
                'name': 'Evening Star',
                'type': 'bearish',
                'strength': 0.85,
                'description': 'Strong bearish reversal pattern'
            })
        
        # Three White Soldiers
        if len(df) >= 3 and self._is_three_white_soldiers(latest, prev, prev2):
            patterns.append({
                'name': 'Three White Soldiers',
                'type': 'bullish',
                'strength': 0.9,
                'description': 'Very strong bullish continuation'
            })
        
        # Three Black Crows
        if len(df) >= 3 and self._is_three_black_crows(latest, prev, prev2):
            patterns.append({
                'name': 'Three Black Crows',
                'type': 'bearish',
                'strength': 0.9,
                'description': 'Very strong bearish continuation'
            })
        
        return patterns
    
    def _is_doji(self, candle) -> bool:
        """Check if candle is a Doji"""
        body = abs(candle['close'] - candle['open'])
        range_high_low = candle['high'] - candle['low']
        if range_high_low == 0:
            return False
        return (body / range_high_low) < 0.1
    
    def _is_hammer(self, candle) -> bool:
        """Check if candle is a Hammer"""
        body = abs(candle['close'] - candle['open'])
        upper_shadow = candle['high'] - max(candle['open'], candle['close'])
        lower_shadow = min(candle['open'], candle['close']) - candle['low']
        return (lower_shadow > 2 * body) and (upper_shadow < body * 0.5)
    
    def _is_inverted_hammer(self, candle) -> bool:
        """Check if candle is an Inverted Hammer"""
        body = abs(candle['close'] - candle['open'])
        upper_shadow = candle['high'] - max(candle['open'], candle['close'])
        lower_shadow = min(candle['open'], candle['close']) - candle['low']
        return (upper_shadow > 2 * body) and (lower_shadow < body * 0.5)
    
    def _is_shooting_star(self, candle) -> bool:
        """Check if candle is a Shooting Star"""
        body = abs(candle['close'] - candle['open'])
        upper_shadow = candle['high'] - max(candle['open'], candle['close'])
        lower_shadow = min(candle['open'], candle['close']) - candle['low']
        return (upper_shadow > 2 * body) and (lower_shadow < body * 0.5) and (candle['close'] < candle['open'])
    
    def _is_bullish_engulfing(self, current, previous) -> bool:
        """Check for Bullish Engulfing pattern"""
        return (previous['close'] < previous['open'] and 
                current['close'] > current['open'] and
                current['open'] < previous['close'] and
                current['close'] > previous['open'])
    
    def _is_bearish_engulfing(self, current, previous) -> bool:
        """Check for Bearish Engulfing pattern"""
        return (previous['close'] > previous['open'] and 
                current['close'] < current['open'] and
                current['open'] > previous['close'] and
                current['close'] < previous['open'])
    
    def _is_morning_star(self, current, middle, previous) -> bool:
        """Check for Morning Star pattern"""
        return (previous['close'] < previous['open'] and
                abs(middle['close'] - middle['open']) < min(
                    abs(previous['close'] - previous['open']),
                    abs(current['close'] - current['open'])
                ) * 0.5 and
                current['close'] > current['open'] and
                current['close'] > (previous['open'] + previous['close']) / 2)
    
    def _is_evening_star(self, current, middle, previous) -> bool:
        """Check for Evening Star pattern"""
        return (previous['close'] > previous['open'] and
                abs(middle['close'] - middle['open']) < min(
                    abs(previous['close'] - previous['open']),
                    abs(current['close'] - current['open'])
                ) * 0.5 and
                current['close'] < current['open'] and
                current['close'] < (previous['open'] + previous['close']) / 2)
    
    def _is_three_white_soldiers(self, current, middle, previous) -> bool:
        """Check for Three White Soldiers pattern"""
        return (previous['close'] > previous['open'] and
                middle['close'] > middle['open'] and
                current['close'] > current['open'] and
                previous['close'] < middle['close'] < current['close'] and
                previous['open'] < middle['open'] < current['open'])
    
    def _is_three_black_crows(self, current, middle, previous) -> bool:
        """Check for Three Black Crows pattern"""
        return (previous['close'] < previous['open'] and
                middle['close'] < middle['open'] and
                current['close'] < current['open'] and
                previous['close'] > middle['close'] > current['close'] and
                previous['open'] > middle['open'] > current['open'])
    
    def generate_signal(self, df: pd.DataFrame, patterns: List[Dict]) -> Dict:
        """Generate overall trading signal based on all indicators"""
        if len(df) < 50:
            return {'signal': 'NEUTRAL', 'strength': 0, 'reasons': ['Insufficient data']}
        
        latest = df.iloc[-1]
        reasons = []
        bullish_score = 0
        bearish_score = 0
        
        # RSI Analysis
        if latest['rsi_14'] < 30:
            bullish_score += 2
            reasons.append(f"RSI oversold at {latest['rsi_14']:.2f}")
        elif latest['rsi_14'] > 70:
            bearish_score += 2
            reasons.append(f"RSI overbought at {latest['rsi_14']:.2f}")
        
        # MACD Analysis
        if latest['macd'] > latest['macd_signal']:
            bullish_score += 1
            reasons.append("MACD bullish crossover")
        else:
            bearish_score += 1
            reasons.append("MACD bearish crossover")
        
        # EMA Analysis
        if latest['close'] > latest['ema_12'] > latest['ema_26']:
            bullish_score += 2
            reasons.append("Price above EMAs (bullish alignment)")
        elif latest['close'] < latest['ema_12'] < latest['ema_26']:
            bearish_score += 2
            reasons.append("Price below EMAs (bearish alignment)")
        
        # Bollinger Bands
        if latest['close'] < latest['bb_lower']:
            bullish_score += 1
            reasons.append("Price below lower Bollinger Band")
        elif latest['close'] > latest['bb_upper']:
            bearish_score += 1
            reasons.append("Price above upper Bollinger Band")
        
        # Stochastic
        if latest['stoch_k'] < 20 and latest['stoch_k'] > latest['stoch_d']:
            bullish_score += 1
            reasons.append("Stochastic oversold with bullish crossover")
        elif latest['stoch_k'] > 80 and latest['stoch_k'] < latest['stoch_d']:
            bearish_score += 1
            reasons.append("Stochastic overbought with bearish crossover")
        
        # ADX Trend Strength
        if latest['adx'] > 25:
            if latest['close'] > latest['ema_200']:
                bullish_score += 1
                reasons.append(f"Strong uptrend (ADX: {latest['adx']:.2f})")
            else:
                bearish_score += 1
                reasons.append(f"Strong downtrend (ADX: {latest['adx']:.2f})")
        
        # Candlestick Patterns
        for pattern in patterns:
            if pattern['type'] == 'bullish':
                bullish_score += pattern['strength'] * 2
                reasons.append(f"Pattern: {pattern['name']} (bullish)")
            elif pattern['type'] == 'bearish':
                bearish_score += pattern['strength'] * 2
                reasons.append(f"Pattern: {pattern['name']} (bearish)")
        
        # Determine final signal
        total_score = bullish_score + bearish_score
        if total_score == 0:
            signal = 'NEUTRAL'
            strength = 0
        elif bullish_score > bearish_score:
            signal = 'BUY'
            strength = min((bullish_score - bearish_score) / total_score, 1.0)
        else:
            signal = 'SELL'
            strength = min((bearish_score - bullish_score) / total_score, 1.0)
        
        return {
            'signal': signal,
            'strength': round(strength * 100, 2),
            'bullish_score': bullish_score,
            'bearish_score': bearish_score,
            'reasons': reasons[:5]  # Top 5 reasons
        }
    
    def calculate_tp_sl(self, df: pd.DataFrame, signal: str) -> Dict:
        """Calculate Take Profit and Stop Loss levels"""
        if len(df) < 20:
            return {}
        
        latest = df.iloc[-1]
        atr = latest.get('atr', latest['close'] * 0.02)
        
        if signal == 'BUY':
            # For long positions
            sl_distance = atr * 1.5
            tp_distance = atr * 3.0
            
            stop_loss = latest['close'] - sl_distance
            take_profit = latest['close'] + tp_distance
            
            # Adjust SL to recent support
            recent_lows = df['low'].iloc[-20:].min()
            if recent_lows > stop_loss:
                stop_loss = recent_lows * 0.995  # Just below recent low
            
        elif signal == 'SELL':
            # For short positions
            sl_distance = atr * 1.5
            tp_distance = atr * 3.0
            
            stop_loss = latest['close'] + sl_distance
            take_profit = latest['close'] - tp_distance
            
            # Adjust SL to recent resistance
            recent_highs = df['high'].iloc[-20:].max()
            if recent_highs < stop_loss:
                stop_loss = recent_highs * 1.005  # Just above recent high
        
        else:
            return {}
        
        # Calculate risk-reward ratio
        risk = abs(latest['close'] - stop_loss)
        reward = abs(take_profit - latest['close'])
        rr_ratio = reward / risk if risk > 0 else 0
        
        return {
            'entry': round(latest['close'], 8),
            'stop_loss': round(stop_loss, 8),
            'take_profit': round(take_profit, 8),
            'risk_reward_ratio': round(rr_ratio, 2),
            'risk_percent': round((risk / latest['close']) * 100, 2),
            'reward_percent': round((reward / latest['close']) * 100, 2)
        }
