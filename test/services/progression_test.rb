require "test_helper"

class ProgressionTest < ActiveSupport::TestCase
  setup do
    @user = User.create!(email_address: "nueva@example.com", password: "secreta123")
  end

  def read_books(count, pages: 400, genres: %w[novela], author: nil)
    count.times.map do |i|
      book = Book.create!(title: "Libro #{i}", source: "t", external_id: "#{genres.first}-#{i}-#{rand(1_000_000)}",
                          pages: pages, genres: genres, authors: [ author || "Autor #{i}" ])
      @user.user_books.create!(book: book).tap { |ub| ub.update!(status: :leido) }
    end
  end

  test "new users start in levels mode with a single shelf" do
    assert_equal "niveles", @user.progression
    assert_equal({ ground: [ 1 ], loft: [] }, @user.room.structure)
  end

  test "reading levels up, unlocks achievements and grows the wall" do
    room = @user.room
    read_books(1)

    celebration = @user.progression_state.sync!

    assert_equal 3, @user.reload.level
    assert_includes celebration[:achievements].map { |a| a[:title] }, "Primera página"
    assert_equal [ 2, 3 ], celebration[:unlocks].map { |u| u[:level] }
    assert_equal({ ground: [ 3 ], loft: [] }, room.reload.structure)
  end

  test "levels never go down and achievements are kept" do
    ub = read_books(1).first
    @user.progression_state.sync!
    ub.update!(status: :por_leer)

    @user.progression_state.sync!

    assert_equal 3, @user.reload.level
    assert @user.achievements.exists?(key: "primer_libro")
  end

  test "achievements by genre, author and streak" do
    read_books(5, genres: %w[fantasia], author: "Tolkien")
    3.times { |i| ReadingDay.mark!(@user, Date.current - i) }

    @user.progression_state.sync!

    keys = @user.achievements.pluck(:key)
    assert_includes keys, "especialista"
    assert_includes keys, "autor_fiel"
    assert_includes keys, "racha_3"
    assert_equal 3, @user.progression_state.details[:streak][:current]
  end

  test "locks decor, styles and walls until their level" do
    progression = @user.progression_state
    assert_not progression.decor_allowed?("vitrina")
    assert_not progression.style_allowed?("senorial")
    assert progression.style_allowed?("rustico")
    assert_equal 1, progression.walls_allowed
    assert_equal 8, progression.wall_props[:decor_locks]["vitrina"]
  end

  test "free mode unlocks everything and keeps 4 shelves" do
    @user.update!(progression: "libre")
    progression = @user.progression_state
    assert progression.decor_allowed?("vitrina")
    assert progression.style_allowed?("senorial")
    assert_equal({ ground: [ 4 ], loft: [] }, progression.layout)
  end

  test "the loft arrives at level 12" do
    assert_equal [ 3 ], Progression.unlocked_at(12)[:loft]
    assert_empty Progression.unlocked_at(11)[:loft]
    assert_equal 12, Progression.level_for(Progression::LEVELS[11][:xp])
  end

  test "building the structure never deletes books" do
    room = @user.room
    room.build_structure!({ ground: [ 4, 4 ], loft: [ 3 ] })
    ub = @user.user_books.create!(book: Book.create!(title: "X", source: "t", external_id: "x"), shelf: room.bookcases.ground.last.shelves.last)

    room.build_structure!({ ground: [ 1 ], loft: [] }, prune: true)

    assert_equal({ ground: [ 1, 4 ], loft: [] }, room.reload.structure)
    assert ub.reload.shelf
  end

  test "genres are normalized from categories" do
    assert_equal %w[ciencia_ficcion], Genres.from([ "Fiction / Science Fiction / General" ])
    assert_equal %w[historia], Genres.from([ "History" ])
    assert_equal %w[novela], Genres.from([ "Fiction" ])
  end
end
