const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const LoginAttempt = require('../models/LoginAttempt');
const authRoutes = require('../routes/auth');

const previousSecret = process.env.JWT_SECRET;
const previousState = mongoose.connection.readyState;
const originalInit = LoginAttempt.init;
const originalUpdate = LoginAttempt.collection.findOneAndUpdate;
const originalFindUser = User.findOne;
const attempts = new Map();
let server;
let baseUrl;
let updates = [];

const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);

test.before(async function () {
    process.env.JWT_SECRET = 'login-rate-test-secret';
    mongoose.connection.readyState = 1;
    LoginAttempt.init = async function () {};
    LoginAttempt.collection.findOneAndUpdate = async function (filter, update, options) {
        updates.push({ filter: filter, update: update, options: options });
        const now = update[0].$set.attempts.$cond[0].$gt[1];
        const expiry = update[0].$set.expiresAt.$cond[2];
        let record = attempts.get(filter._id);

        if (!record || record.expiresAt <= now) {
            record = { attempts: 0, expiresAt: expiry };
        }

        record.attempts += 1;
        attempts.set(filter._id, record);
        return record;
    };
    User.findOne = async function (query) {
        if (query.email !== 'valid@example.test') return null;
        return {
            _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439011'),
            name: 'Test User',
            email: query.email,
            phone: '9876543210',
            role: 'customer',
            passwordHash: bcrypt.hashSync('correct-password', 4)
        };
    };
    await new Promise(function (resolve) {
        server = app.listen(0, function () {
            baseUrl = 'http://127.0.0.1:' + server.address().port;
            resolve();
        });
    });
});

test.after(async function () {
    LoginAttempt.init = originalInit;
    LoginAttempt.collection.findOneAndUpdate = originalUpdate;
    User.findOne = originalFindUser;
    mongoose.connection.readyState = previousState;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    await new Promise(function (resolve) { server.close(resolve); });
});

async function signIn(email, password) {
    return fetch(baseUrl + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password })
    });
}

test('attempt records have an automatic expiration index', function () {
    assert.ok(LoginAttempt.schema.indexes().some(function (index) {
        return index[0].expiresAt === 1 && index[1].expireAfterSeconds === 0;
    }));
});

test('sign-in locks an email after ten attempts without storing the address', async function () {
    attempts.clear();
    updates = [];
    for (let index = 0; index < 10; index += 1) {
        assert.equal((await signIn('User@example.test', 'wrong')).status, 401);
    }

    const response = await signIn('user@example.test', 'wrong');
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get('retry-after')) > 0);
    assert.match(updates[0].filter._id, /^[a-f0-9]{64}$/);
    assert.equal(updates[0].options.upsert, true);
    assert.equal(updates[0].options.returnDocument, 'after');
    assert.equal(updates[0].update[0].$set.attempts.$cond[1].$add[1], 1);
});

test('another email can sign in and an expired window can be retried', async function () {
    assert.equal((await signIn('valid@example.test', 'correct-password')).status, 200);
    const firstKey = updates[0].filter._id;
    attempts.get(firstKey).expiresAt = new Date(0);
    assert.equal((await signIn('user@example.test', 'wrong')).status, 401);
});

test('sign-in fails closed when the attempt store is unavailable', async function () {
    LoginAttempt.init = async function () { throw new Error('test store unavailable'); };
    const response = await signIn('unavailable@example.test', 'wrong');
    assert.equal(response.status, 503);
});