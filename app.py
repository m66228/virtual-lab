"""Удобный запуск Flask-проекта из корня: python app.py."""
from virtual_lab.app import app

if __name__ == '__main__':
    print('\nВиртуальный кабинет — локальная 3D-лаборатория')
    print('Открой http://127.0.0.1:5000\n')
    app.run(host='127.0.0.1', port=5000, debug=False)
