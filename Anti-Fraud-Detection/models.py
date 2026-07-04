import uuid
from datetime import datetime
from extensions import db

class User(db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(128), nullable=False)

class Dataset(db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    filename = db.Column(db.String(255), nullable=False)
    upload_time = db.Column(db.DateTime, default=datetime.utcnow)
    num_records = db.Column(db.Integer, nullable=True)
    results = db.relationship('AnalysisResult', backref='dataset', lazy=True, cascade='all, delete-orphan')

class AnalysisResult(db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dataset_id = db.Column(db.String(36), db.ForeignKey('dataset.id'), nullable=False)
    model_type = db.Column(db.String(50), nullable=False)
    status = db.Column(db.String(20), default='pending')  # pending, success, failed
    task_id = db.Column(db.String(50), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    metrics = db.Column(db.JSON, nullable=True)
    fraud_detected = db.Column(db.Integer, nullable=True)
    legit_detected = db.Column(db.Integer, nullable=True)
