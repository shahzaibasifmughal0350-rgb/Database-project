"""
base_repository.py - the generic "data access" class.

A repository is the ONLY place that knows HOW data is stored.
Right now the storage is a JSON file. Later you can write a new class with the
same methods (all, get, add, update, delete, next_id) that talks to SQLite or
PostgreSQL, and the services / routes / frontend will not need to change.
"""
import json
import os
import threading


class JsonRepository:
    filename = ""     # e.g. "patients.json" (set by each subclass)
    id_prefix = ""    # e.g. "P" -> P001
    id_width = 3      # number of digits in the id

    def __init__(self, data_dir):
        self._path = os.path.join(data_dir, self.filename)
        # The lock stops two requests from writing the same file at the same moment.
        self._lock = threading.RLock()

    # ---- low level file access
    def _read(self):
        with open(self._path, "r", encoding="utf-8") as handle:
            return json.load(handle)

    def _write(self, records):
        # Write to a temporary file first, then swap it in: a crash can't corrupt the data.
        temp_path = self._path + ".tmp"
        with open(temp_path, "w", encoding="utf-8") as handle:
            json.dump(records, handle, indent=2, ensure_ascii=False)
        os.replace(temp_path, self._path)

    # ---- public methods (this is the "interface" a database version must keep)
    def all(self):
        with self._lock:
            return self._read()

    def get(self, record_id):
        return next((r for r in self.all() if r["id"] == record_id), None)

    def next_id(self):
        numbers = [int(r["id"][len(self.id_prefix):]) for r in self.all()]
        return f"{self.id_prefix}{(max(numbers) + 1 if numbers else 1):0{self.id_width}d}"

    def add(self, record):
        with self._lock:
            records = self._read()
            record.setdefault("id", self.next_id())
            records.append(record)
            self._write(records)
            return record

    def update(self, record_id, changes):
        with self._lock:
            records = self._read()
            for record in records:
                if record["id"] == record_id:
                    record.update(changes)
                    self._write(records)
                    return record
            return None

    def delete(self, record_id):
        with self._lock:
            records = self._read()
            kept = [r for r in records if r["id"] != record_id]
            if len(kept) == len(records):
                return False
            self._write(kept)
            return True

    def replace_all(self, records):
        with self._lock:
            self._write(records)
