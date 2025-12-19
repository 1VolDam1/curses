const db = require('../config/db');
const bcrypt = require('bcryptjs');
const { generateToken } = require('../utils/jwt');

const register = async (req, res, next) => {
    try {
        const { name, email, password } = req.body;
        
        const existingUser = await db.getOne('SELECT email FROM users WHERE email = ?', [email]);
        if (existingUser) {
            res.status(400);
            throw new Error('User already exists');
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const result = await db.runQuery(
            'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
            [name, email, hashedPassword]
        );

        const user = { id: result.lastID, name, email };
        
        res.status(201).json({
            user,
            token: generateToken(user.id),
        });
    } catch (error) {
        next(error);
    }
};

const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        
        const user = await db.getOne('SELECT * FROM users WHERE email = ?', [email]);
        
        if (user && (await bcrypt.compare(password, user.password))) {
            res.json({
                user: { id: user.id, name: user.name, email: user.email },
                token: generateToken(user.id),
            });
        } else {
            res.status(401);
            throw new Error('Invalid email or password');
        }
    } catch (error) {
        next(error);
    }
};

module.exports = { register, login };
