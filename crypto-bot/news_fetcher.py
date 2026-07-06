"""
News Fetcher and Sentiment Analyzer
Fetches crypto news and analyzes market sentiment
"""
import requests
from typing import List, Dict, Optional
from datetime import datetime, timedelta
from bs4 import BeautifulSoup
import aiohttp
import asyncio


class NewsFetcher:
    """Fetches and analyzes cryptocurrency news for sentiment"""
    
    def __init__(self):
        self.news_sources = [
            {
                'name': 'CoinDesk',
                'url': 'https://www.coindesk.com/arc/outboundfeeds/rss/',
                'enabled': True
            },
            {
                'name': 'Cointelegraph',
                'url': 'https://cointelegraph.com/rss',
                'enabled': True
            },
            {
                'name': 'CryptoSlate',
                'url': 'https://cryptoslate.com/feed/',
                'enabled': True
            },
            {
                'name': 'Bitcoin Magazine',
                'url': 'https://bitcoinmagazine.com/.rss/full.xml',
                'enabled': True
            }
        ]
        
        self.sentiment_keywords = {
            'positive': [
                'bullish', 'surge', 'rally', 'gain', 'rise', 'jump', 'soar', 
                'breakthrough', 'adoption', 'partnership', 'upgrade', 'success',
                'profit', 'growth', 'milestone', 'record', 'innovation', 'approval'
            ],
            'negative': [
                'bearish', 'crash', 'drop', 'fall', 'decline', 'plunge', 'loss',
                'hack', 'attack', 'ban', 'regulation', 'lawsuit', 'scam', 'fraud',
                'warning', 'risk', 'sell', 'dump', 'collapse', 'failure'
            ],
            'neutral': [
                'analysis', 'report', 'update', 'announcement', 'launch', 'release',
                'trading', 'market', 'price', 'value', 'volume'
            ]
        }
    
    async def fetch_news(self, limit: int = 20) -> List[Dict]:
        """Fetch latest crypto news from multiple sources"""
        all_news = []
        
        async with aiohttp.ClientSession() as session:
            tasks = []
            
            for source in self.news_sources:
                if source['enabled']:
                    tasks.append(self._fetch_source(session, source))
            
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            for result in results:
                if isinstance(result, list):
                    all_news.extend(result)
        
        # Sort by date and limit
        all_news.sort(key=lambda x: x.get('published', ''), reverse=True)
        return all_news[:limit]
    
    async def _fetch_source(self, session: aiohttp.ClientSession, source: Dict) -> List[Dict]:
        """Fetch news from a single source"""
        try:
            async with session.get(source['url'], timeout=10) as response:
                if response.status == 200:
                    xml_content = await response.text()
                    return self._parse_rss(xml_content, source['name'])
        except Exception as e:
            print(f"Error fetching {source['name']}: {e}")
        
        return []
    
    def _parse_rss(self, xml_content: str, source_name: str) -> List[Dict]:
        """Parse RSS feed content"""
        news_items = []
        
        try:
            soup = BeautifulSoup(xml_content, 'lxml-xml')
            items = soup.find_all('item')[:10]  # Limit per source
            
            for item in items:
                title_elem = item.find('title')
                link_elem = item.find('link')
                desc_elem = item.find('description')
                pubdate_elem = item.find('pubDate')
                
                if title_elem and link_elem:
                    title = title_elem.get_text(strip=True)
                    link = link_elem.get_text(strip=True)
                    description = desc_elem.get_text(strip=True) if desc_elem else ''
                    published = pubdate_elem.get_text(strip=True) if pubdate_elem else ''
                    
                    # Analyze sentiment
                    sentiment = self.analyze_sentiment(title + ' ' + description)
                    
                    news_items.append({
                        'title': title,
                        'link': link,
                        'description': description[:200] + '...' if len(description) > 200 else description,
                        'source': source_name,
                        'published': published,
                        'sentiment': sentiment,
                        'timestamp': datetime.now().isoformat()
                    })
        except Exception as e:
            print(f"Error parsing RSS: {e}")
        
        return news_items
    
    def analyze_sentiment(self, text: str) -> Dict:
        """Analyze sentiment of news text"""
        text_lower = text.lower()
        
        positive_count = sum(1 for word in self.sentiment_keywords['positive'] if word in text_lower)
        negative_count = sum(1 for word in self.sentiment_keywords['negative'] if word in text_lower)
        neutral_count = sum(1 for word in self.sentiment_keywords['neutral'] if word in text_lower)
        
        total = positive_count + negative_count + neutral_count
        
        if total == 0:
            return {
                'label': 'NEUTRAL',
                'score': 0.5,
                'positive': 0,
                'negative': 0,
                'neutral': 0
            }
        
        positive_score = positive_count / total
        negative_score = negative_count / total
        
        if positive_score > negative_score + 0.2:
            label = 'POSITIVE'
        elif negative_score > positive_score + 0.2:
            label = 'NEGATIVE'
        else:
            label = 'NEUTRAL'
        
        return {
            'label': label,
            'score': round((positive_score - negative_score + 1) / 2, 2),
            'positive': positive_count,
            'negative': negative_count,
            'neutral': neutral_count
        }
    
    def get_market_sentiment_summary(self, news_list: List[Dict]) -> Dict:
        """Generate overall market sentiment summary"""
        if not news_list:
            return {
                'overall_sentiment': 'NEUTRAL',
                'average_score': 0.5,
                'positive_count': 0,
                'negative_count': 0,
                'neutral_count': 0,
                'total_articles': 0
            }
        
        positive_count = sum(1 for n in news_list if n['sentiment']['label'] == 'POSITIVE')
        negative_count = sum(1 for n in news_list if n['sentiment']['label'] == 'NEGATIVE')
        neutral_count = sum(1 for n in news_list if n['sentiment']['label'] == 'NEUTRAL')
        
        avg_score = sum(n['sentiment']['score'] for n in news_list) / len(news_list)
        
        if positive_count > negative_count * 1.5:
            overall = 'BULLISH'
        elif negative_count > positive_count * 1.5:
            overall = 'BEARISH'
        else:
            overall = 'NEUTRAL'
        
        return {
            'overall_sentiment': overall,
            'average_score': round(avg_score, 2),
            'positive_count': positive_count,
            'negative_count': negative_count,
            'neutral_count': neutral_count,
            'total_articles': len(news_list),
            'last_updated': datetime.now().isoformat()
        }
