#!/bin/bash
# Script start Minh An AI Agent localhost:3000

PORT=3000
echo "🚀 Đang khởi động Minh An AI Agent B2B trên http://localhost:${PORT}..."

# Open browser after 1 second in background
(sleep 1 && open "http://localhost:${PORT}") &

# Run ruby WEBrick server
ruby server.rb

