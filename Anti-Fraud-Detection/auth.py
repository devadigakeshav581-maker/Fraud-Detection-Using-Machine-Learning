from functools import wraps

from flask import Flask
from flask_login import LoginManager, UserMixin, login_user
from werkzeug.security import check_password_hash, generate_password_hash

from config import ADMIN_PASSWORD, ADMIN_USERNAME, AUTH_ENABLED


class User(UserMixin):
    def __init__(self, user_id):
        self.id = user_id


login_manager = LoginManager()
login_manager.login_view = 'auth.login'
login_manager.login_message_category = 'info'


def init_auth(app: Flask):
    login_manager.init_app(app)
    app.config['AUTH_ENABLED'] = AUTH_ENABLED
    app.config['_admin_hash'] = generate_password_hash(ADMIN_PASSWORD)


@login_manager.user_loader
def load_user(user_id):
    if user_id == ADMIN_USERNAME:
        return User(user_id)
    return None


def authenticate(username, password):
    from flask import current_app
    if username == ADMIN_USERNAME and check_password_hash(current_app.config['_admin_hash'], password):
        return User(username)
    return None


def auth_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        from flask import current_app
        from flask_login import login_required
        if current_app.config.get('AUTH_ENABLED'):
            return login_required(f)(*args, **kwargs)
        return f(*args, **kwargs)
    return decorated
