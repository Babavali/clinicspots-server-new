# Base image
FROM node:16-alpine

# Install Python, build tools, and curl development headers
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    curl \
    curl-dev

# Set working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the rest of the application code
COPY . .

# Expose the application port
EXPOSE 3000

# Start the application
CMD ["npm", "run", "dev"]
