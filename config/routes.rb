Rails.application.routes.draw do
  # Redirect to localhost from 127.0.0.1 to use same IP address with Vite server
  constraints(host: "127.0.0.1") do
    get "(*path)", to: redirect { |params, req| "#{req.protocol}localhost:#{req.port}/#{params[:path]}" }
  end

  resource :session
  resource :registration, only: %i[new create]
  resources :passwords, param: :token

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  get "up" => "rails/health#show", as: :rails_health_check

  resource :preferences, only: :update
  resources :rooms, only: %i[create update destroy]
  resources :imports, only: :create
  resource :stats, only: :show
  get "progreso", to: "progress#show", as: :progress
  resources :reading_goals, only: %i[create destroy]
  get "s/:token", to: "public_rooms#show", as: :public_room
  get "books/search", to: "books#search", as: :search_books
  get "books/:id/cover", to: "books#cover", as: :book_cover
  resources :user_books, only: %i[create update destroy] do
    member do
      patch :move
      post :spine_photo
      delete :spine_photo, action: :destroy_spine_photo
    end
    resources :notes, controller: "book_notes", only: %i[index create]
  end
  resources :book_notes, only: %i[update destroy]

  root "home#index"
end
