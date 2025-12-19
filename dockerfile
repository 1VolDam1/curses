# Use official Node.js image
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY . .

# Set default environment variables
ENV PORT=3000

# Expose port
EXPOSE 3000

# Create directory for SQLite database
RUN mkdir -p database

# Start the application
CMD ["npm", "start"]
