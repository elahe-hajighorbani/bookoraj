
from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context

from app.config import settings
from app.database import Base
import app.models


config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)


# دریافت آدرس دیتابیس از تنظیمات پروژه
config.set_main_option(
    "sqlalchemy.url",
    settings.DATABASE_URL.render_as_string(hide_password=False).replace("%", "%%")
)


# معرفی مدل‌ها به Alembic
target_metadata = Base.metadata

def include_name(name, type_, parent_names):
    if type_ == "schema":
        return name in (None, "public")

    if type_ == "table":
        return name in target_metadata.tables

    return True

def run_migrations_offline() -> None:
    url = settings.DATABASE_URL.render_as_string(hide_password=False)

    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        include_name=include_name,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            include_name=include_name,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
