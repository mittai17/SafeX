#!/bin/bash
set -e

# Colors
GREEN='\033[0;32m'
NC='\033[0m'

echo -e "${GREEN}🚀 CyberGuard SaaS: Production Deployment Sequence${NC}"

# Check for Docker
if ! command -v docker &> /dev/null; then
    echo "Docker could not be found. Please install Docker."
    exit 1
fi

# Ensure Certs Exist
if [ ! -f ./certs/privkey.pem ]; then
    echo "Generating Self-Signed SSL Certificates for localhost..."
    mkdir -p certs
    openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
        -keyout certs/privkey.pem \
        -out certs/fullchain.pem \
        -subj "/C=US/ST=Demo/L=Cyber/O=CyberGuard/CN=localhost"
fi

echo "📦 Building Optimized Containers (Frontend & Backend)..."
# We need to run this from the deployment directory but context is relative
# docker-compose.prod.yml expects context to be ../backend etc.
docker-compose -f docker-compose.prod.yml up --build -d

echo -e "${GREEN}✅ Deployment Complete!${NC}"
echo -e "   - Frontend: https://localhost (Accept Security Warning)"
echo -e "   - Backend:  https://localhost/api"
echo -e "   - Database: Isolated in 'data_net'"
echo ""
echo "Type 'docker-compose -f docker-compose.prod.yml logs -f' to monitor."
