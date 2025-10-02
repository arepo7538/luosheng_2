# QuickDraw - Multiplayer Drawing Game

## Team Members
- YU LINGFENG ([Student ID])
- YANG LUO ([Student ID])  
- ZHOU ZHENHUAN ([Student ID])

## Project Description
A real-time drawing and guessing game for 3-6 players. One player draws a word on a shared canvas while others guess in chat. Players earn points for correct guesses and fast answers. The game rotates drawers each round and tracks scores. Features include basic drawing tools (colors, eraser, clear), 60-second timer, and automatic answer checking.

## Additional Features (Updated Requirements)

### AI Drawing Evaluation
- LLM analyzes completed drawings and provides quality scores (0-100)
- Evaluates based on accuracy, clarity, and creativity
- AI feedback displayed after each round
- Uses Claude API or OpenAI GPT-4 Vision API

### User Authentication & Leaderboard
- User registration and login system
- Each player has a persistent account
- AI-generated drawing scores saved to user profile
- Global leaderboard ranking players by total AI scores
- Personal statistics tracking (games played, average score, best score)

## APIs to Use
- **Socket.io** - Real-time communication for drawing sync, chat, and game state
- **MongoDB Atlas** - Store users, game history, scores, and leaderboard data (free tier)
- **Claude API / OpenAI GPT-4 Vision** - AI evaluation of drawings
- **Cloudinary** - Store drawing images for AI analysis (free tier)
- **JWT + bcrypt** - User authentication and password security
- **Optional: Random Word API** - Generate words (fallback to hardcoded list)

## Tech Stack
- Frontend: React, HTML5 Canvas, TailwindCSS
- Backend: Node.js, Express, Socket.io
- Authentication: JWT + bcrypt
- Database: MongoDB
- AI: Claude 4 API (or OpenAI)
- Deploy: Vercel + Render (both free)

## Figma Design
[Link will be added after design completion]

## Development Timeline
- Weeks 1-2: Design + basic setup + user authentication
- Weeks 3-4: Canvas + Socket.io implementation
- Week 5: Game logic + chat system + AI integration
- Week 6: Leaderboard system + polish + testing
- Week 7: Deploy + demo preparation
