# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_10_010000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "achievements", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "key", null: false
    t.datetime "unlocked_at", null: false
    t.index ["user_id", "key"], name: "index_achievements_on_user_id_and_key", unique: true
    t.index ["user_id"], name: "index_achievements_on_user_id"
  end

  create_table "active_storage_attachments", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "book_notes", force: :cascade do |t|
    t.bigint "user_book_id", null: false
    t.integer "kind", default: 0, null: false
    t.text "body", null: false
    t.integer "page"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_book_id", "created_at"], name: "index_book_notes_on_user_book_id_and_created_at"
    t.index ["user_book_id"], name: "index_book_notes_on_user_book_id"
  end

  create_table "bookcases", force: :cascade do |t|
    t.bigint "room_id", null: false
    t.integer "position", default: 0, null: false
    t.integer "shelves_count", default: 4, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "tier", default: 0, null: false
    t.index ["room_id"], name: "index_bookcases_on_room_id"
  end

  create_table "books", force: :cascade do |t|
    t.string "isbn13"
    t.string "title", null: false
    t.string "authors", default: [], null: false, array: true
    t.integer "pages"
    t.integer "height_mm"
    t.integer "thickness_mm"
    t.string "cover_url"
    t.string "spine_color"
    t.string "source", null: false
    t.string "external_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "publisher"
    t.jsonb "spine_design"
    t.string "genres", default: [], null: false, array: true
    t.index ["isbn13"], name: "index_books_on_isbn13", unique: true, where: "(isbn13 IS NOT NULL)"
    t.index ["source", "external_id"], name: "index_books_on_source_and_external_id", unique: true
  end

  create_table "reading_days", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.date "day", null: false
    t.index ["user_id", "day"], name: "index_reading_days_on_user_id_and_day", unique: true
  end

  create_table "reading_goals", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.integer "year", null: false
    t.integer "target", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "year"], name: "index_reading_goals_on_user_id_and_year", unique: true
    t.index ["user_id"], name: "index_reading_goals_on_user_id"
  end

  create_table "reading_logs", force: :cascade do |t|
    t.bigint "user_book_id", null: false
    t.date "day", null: false
    t.integer "page"
    t.integer "progress", null: false
    t.integer "start_page"
    t.integer "start_progress", default: 0, null: false
    t.index ["user_book_id", "day"], name: "index_reading_logs_on_user_book_id_and_day", unique: true
  end

  create_table "rooms", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "name", default: "Mi pared", null: false
    t.string "style", default: "moderno", null: false
    t.jsonb "settings", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "share_token", null: false
    t.boolean "public", default: false, null: false
    t.index ["share_token"], name: "index_rooms_on_share_token", unique: true
    t.index ["user_id"], name: "index_rooms_on_user_id"
  end

  create_table "sessions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "ip_address"
    t.string "user_agent"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "shelves", force: :cascade do |t|
    t.bigint "bookcase_id", null: false
    t.integer "position", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["bookcase_id"], name: "index_shelves_on_bookcase_id"
  end

  create_table "user_books", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "book_id", null: false
    t.bigint "shelf_id"
    t.integer "position", default: 0, null: false
    t.integer "status", default: 0, null: false
    t.integer "progress", default: 0, null: false
    t.boolean "favorite", default: false, null: false
    t.integer "rating"
    t.text "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.date "started_at"
    t.date "finished_at"
    t.integer "current_page"
    t.integer "total_pages"
    t.integer "book_notes_count", default: 0, null: false
    t.index ["book_id"], name: "index_user_books_on_book_id"
    t.index ["shelf_id", "position"], name: "index_user_books_on_shelf_id_and_position"
    t.index ["shelf_id"], name: "index_user_books_on_shelf_id"
    t.index ["user_id", "book_id"], name: "index_user_books_on_user_id_and_book_id", unique: true
    t.index ["user_id", "finished_at"], name: "index_user_books_on_user_id_and_finished_at"
    t.index ["user_id"], name: "index_user_books_on_user_id"
  end

  create_table "users", force: :cascade do |t|
    t.string "email_address", null: false
    t.string "password_digest", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "scene_version", default: "realista", null: false
    t.string "progression", default: "niveles", null: false
    t.integer "level", default: 1, null: false
    t.integer "xp", default: 0, null: false
    t.index ["email_address"], name: "index_users_on_email_address", unique: true
  end

  add_foreign_key "achievements", "users"
  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "book_notes", "user_books", on_delete: :cascade
  add_foreign_key "bookcases", "rooms"
  add_foreign_key "reading_days", "users"
  add_foreign_key "reading_goals", "users"
  add_foreign_key "reading_logs", "user_books", on_delete: :cascade
  add_foreign_key "rooms", "users"
  add_foreign_key "sessions", "users"
  add_foreign_key "shelves", "bookcases"
  add_foreign_key "user_books", "books"
  add_foreign_key "user_books", "shelves", on_delete: :nullify
  add_foreign_key "user_books", "users"
end
