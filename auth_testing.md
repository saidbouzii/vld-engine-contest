# Auth-Gated App Testing Playbook (Emergent Google Auth)

## Step 1: Create Test User & Session
```
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  created_at: new Date().toISOString()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000).toISOString(),
  created_at: new Date().toISOString()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

## Step 2: Test Backend API
```
curl -X GET "$BASE/api/auth/me" -H "Authorization: Bearer YOUR_SESSION_TOKEN"
curl -X GET "$BASE/api/spots" -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```
Note: default spots are seeded only on first login via /api/auth/session. For a
manually created test user, POST a spot or manually insert to db.spots with user_id.

## Step 3: Browser Testing
Set cookie session_token (httpOnly, secure, sameSite None, path /), then goto app.

## Checklist
- users doc has user_id; sessions.user_id matches
- all queries use {"_id":0}
- /api/auth/me returns user (not 401)
- Dashboard loads without redirect
- Callback detection uses useLocation().hash
