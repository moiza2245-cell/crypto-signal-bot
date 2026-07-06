#!/bin/bash

# Crypto Trading Bot - Deployment Script
# This script helps deploy the bot for 24/7 operation

set -e

echo "=========================================="
echo "🚀 Crypto Trading Bot Deployment Script"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if Docker is installed
check_docker() {
    if ! command -v docker &> /dev/null; then
        echo -e "${RED}❌ Docker is not installed${NC}"
        echo ""
        echo "Please install Docker first:"
        echo "  Ubuntu/Debian: curl -fsSL https://get.docker.com | sh"
        echo "  macOS: brew install --cask docker"
        echo "  Windows: Download from https://docker.com"
        exit 1
    fi
    
    if ! command -v docker-compose &> /dev/null; then
        echo -e "${RED}❌ Docker Compose is not installed${NC}"
        exit 1
    fi
    
    echo -e "${GREEN}✅ Docker and Docker Compose are installed${NC}"
}

# Build the Docker image
build_image() {
    echo ""
    echo -e "${YELLOW}🔨 Building Docker image...${NC}"
    docker-compose build
    echo -e "${GREEN}✅ Build completed${NC}"
}

# Start the bot
start_bot() {
    echo ""
    echo -e "${YELLOW}🚀 Starting Crypto Trading Bot...${NC}"
    docker-compose up -d
    echo -e "${GREEN}✅ Bot started successfully${NC}"
    echo ""
    echo "📊 Dashboard: http://localhost:8000"
    echo "🔌 API: http://localhost:8000/api/signals"
    echo ""
    echo "View logs with: docker-compose logs -f"
}

# Stop the bot
stop_bot() {
    echo ""
    echo -e "${YELLOW}🛑 Stopping Crypto Trading Bot...${NC}"
    docker-compose down
    echo -e "${GREEN}✅ Bot stopped${NC}"
}

# Show logs
show_logs() {
    docker-compose logs -f
}

# Check status
check_status() {
    echo ""
    echo -e "${YELLOW}📊 Bot Status:${NC}"
    docker-compose ps
    echo ""
    
    # Try to fetch health endpoint
    if command -v curl &> /dev/null; then
        echo -e "${YELLOW}🏥 Health Check:${NC}"
        curl -s http://localhost:8000/api/health | python3 -m json.tool 2>/dev/null || echo "Bot may still be starting..."
    fi
}

# Deploy to cloud (instructions)
cloud_deploy_info() {
    echo ""
    echo "=========================================="
    echo "☁️  Cloud Deployment Options"
    echo "=========================================="
    echo ""
    echo "To run this bot 24/7 on cloud (even when your laptop is off):"
    echo ""
    echo "1. DigitalOcean Droplet (\$5-10/month):"
    echo "   - Create account at digitalocean.com"
    echo "   - Create a Ubuntu droplet"
    echo "   - SSH into server: ssh root@your_server_ip"
    echo "   - Install Docker: curl -fsSL https://get.docker.com | sh"
    echo "   - Clone repo and run: docker-compose up -d"
    echo ""
    echo "2. AWS EC2 (Free tier available):"
    echo "   - Create AWS account"
    echo "   - Launch EC2 instance (t2.micro for free tier)"
    echo "   - Install Docker and deploy"
    echo ""
    echo "3. Google Cloud Platform (\$300 free credit):"
    echo "   - Create GCP account"
    echo "   - Create Compute Engine instance"
    echo "   - Deploy with Docker"
    echo ""
    echo "4. Render/Railway (Easy deployment):"
    echo "   - Connect GitHub repo"
    echo "   - Auto-deploy on push"
    echo ""
    echo "After deployment, access from any device:"
    echo "  http://YOUR_SERVER_IP:8000"
    echo ""
}

# Main menu
show_menu() {
    echo ""
    echo "Select an option:"
    echo "1. Build and Start Bot"
    echo "2. Start Bot (already built)"
    echo "3. Stop Bot"
    echo "4. View Logs"
    echo "5. Check Status"
    echo "6. Cloud Deployment Info"
    echo "7. Exit"
    echo ""
}

# Parse command line arguments
if [ $# -gt 0 ]; then
    case $1 in
        build)
            check_docker
            build_image
            start_bot
            ;;
        start)
            start_bot
            ;;
        stop)
            stop_bot
            ;;
        logs)
            show_logs
            ;;
        status)
            check_status
            ;;
        cloud)
            cloud_deploy_info
            ;;
        *)
            echo "Unknown command: $1"
            echo "Available commands: build, start, stop, logs, status, cloud"
            exit 1
            ;;
    esac
    exit 0
fi

# Interactive mode
check_docker

while true; do
    show_menu
    read -p "Enter choice [1-7]: " choice
    
    case $choice in
        1)
            build_image
            start_bot
            ;;
        2)
            start_bot
            ;;
        3)
            stop_bot
            ;;
        4)
            show_logs
            ;;
        5)
            check_status
            ;;
        6)
            cloud_deploy_info
            ;;
        7)
            echo "Goodbye!"
            exit 0
            ;;
        *)
            echo -e "${RED}Invalid option${NC}"
            ;;
    esac
done
